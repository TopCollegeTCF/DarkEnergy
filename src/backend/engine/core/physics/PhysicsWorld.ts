import RAPIER from '@dimforge/rapier2d-deterministic-compat';

let ready: Promise<void> | null = null;

/** Загрузить WASM Rapier один раз (base64 внутри пакета -compat, без отдельного .wasm). */
export function initPhysics(): Promise<void> {
  ready ??= RAPIER.init();
  return ready;
}

/**
 * Группы столкновений Rapier: 16 бит «кто я» и 16 бит «с кем сталкиваюсь».
 * Пара сталкивается, если membership одной пересекается с filter другой и наоборот.
 */
export function interactionGroups(membership: number, filter: number): number {
  return (((membership & 0xffff) << 16) | (filter & 0xffff)) >>> 0;
}

export type CombineRule = 'average' | 'min' | 'multiply' | 'max';

const COMBINE: Record<CombineRule, RAPIER.CoefficientCombineRule> = {
  average: RAPIER.CoefficientCombineRule.Average,
  min: RAPIER.CoefficientCombineRule.Min,
  multiply: RAPIER.CoefficientCombineRule.Multiply,
  max: RAPIER.CoefficientCombineRule.Max,
};

export interface ColliderOptions {
  /** Метка для обработки контактов ('platform', 'hazard:saw', 'portal'…). */
  label: string;
  /** Произвольная ссылка на игровой объект. */
  data?: unknown;
  membership: number;
  filter: number;
  sensor?: boolean;
  friction?: number;
  restitution?: number;
  frictionCombine?: CombineRule;
  restitutionCombine?: CombineRule;
  density?: number;
  /** Сообщать о началах/концах контактов этого коллайдера. */
  events?: boolean;
}

export interface BodyOptions {
  /** Затухание скорости, 1/с (аналог frictionAir у Matter). */
  linearDamping?: number;
  lockRotation?: boolean;
  ccd?: boolean;
}

export interface Contact {
  a: PhysicsCollider;
  b: PhysicsCollider;
  started: boolean;
}

export interface PhysicsWorldOptions {
  /** Гравитация в пикселях/с². */
  gravityY: number;
  /** Пикселей в метре: Rapier настроен на объекты порядка 0.1–10 м. */
  pixelsPerMeter?: number;
}

/** Коллайдер в пиксельных единицах. */
export class PhysicsCollider {
  constructor(
    private readonly world: PhysicsWorld,
    readonly raw: RAPIER.Collider,
    readonly label: string,
    readonly data: unknown,
  ) {}

  get handle(): number {
    return this.raw.handle;
  }

  setRadius(px: number): void {
    this.raw.setRadius(px / this.world.ppm);
  }

  setFriction(value: number): void {
    this.raw.setFriction(value);
  }

  setRestitution(value: number): void {
    this.raw.setRestitution(value);
  }

  setGroups(membership: number, filter: number): void {
    this.raw.setCollisionGroups(interactionGroups(membership, filter));
  }

  setSensor(sensor: boolean): void {
    this.raw.setSensor(sensor);
  }
}

/**
 * Динамическое тело. Позиция и скорость кэшируются после каждого шага
 * (меньше вызовов в WASM); prevX/prevY — позиция до шага для интерполяции.
 * Единицы: пиксели, пиксели/с, импульс — кг·пиксели/с.
 */
export class PhysicsBody {
  x = 0;
  y = 0;
  vx = 0;
  vy = 0;
  prevX = 0;
  prevY = 0;

  constructor(
    private readonly world: PhysicsWorld,
    readonly raw: RAPIER.RigidBody,
    readonly collider: PhysicsCollider,
  ) {
    this.sync();
    this.prevX = this.x;
    this.prevY = this.y;
  }

  get enabled(): boolean {
    return this.raw.isEnabled();
  }

  get mass(): number {
    return this.raw.mass();
  }

  /** Интерполированная позиция между прошлым и текущим шагом. */
  lerpX(alpha: number): number {
    return this.prevX + (this.x - this.prevX) * alpha;
  }

  lerpY(alpha: number): number {
    return this.prevY + (this.y - this.prevY) * alpha;
  }

  setPosition(x: number, y: number): void {
    const ppm = this.world.ppm;
    this.raw.setTranslation({ x: x / ppm, y: y / ppm }, true);
    this.x = x;
    this.y = y;
  }

  /** Переставить без интерполяции (спавн, возврат из пула). */
  teleport(x: number, y: number): void {
    this.setPosition(x, y);
    this.prevX = x;
    this.prevY = y;
  }

  setVelocity(vx: number, vy: number): void {
    const ppm = this.world.ppm;
    this.raw.setLinvel({ x: vx / ppm, y: vy / ppm }, true);
    this.vx = vx;
    this.vy = vy;
  }

  setVelocityY(vy: number): void {
    this.setVelocity(this.vx, vy);
  }

  applyImpulse(ix: number, iy: number): void {
    const ppm = this.world.ppm;
    this.raw.applyImpulse({ x: ix / ppm, y: iy / ppm }, true);
    const mass = this.raw.mass();
    if (mass > 0) {
      this.vx += ix / mass;
      this.vy += iy / mass;
    }
  }

  setEnabled(enabled: boolean): void {
    this.raw.setEnabled(enabled);
  }

  /** Обновить кэш из Rapier (после шага). */
  sync(): void {
    const ppm = this.world.ppm;
    const t = this.raw.translation();
    const v = this.raw.linvel();
    this.x = t.x * ppm;
    this.y = t.y * ppm;
    this.vx = v.x * ppm;
    this.vy = v.y * ppm;
  }
}

/**
 * Обёртка над RAPIER.World в пиксельных единицах: статическая геометрия
 * уровня, динамические тела, сенсоры, очередь контактов. Создаётся на
 * время жизни сцены и освобождает WASM-память в destroy().
 */
export class PhysicsWorld {
  readonly ppm: number;
  private readonly world: RAPIER.World;
  private readonly queue: RAPIER.EventQueue;
  private readonly colliders = new Map<number, PhysicsCollider>();
  private readonly bodies = new Set<PhysicsBody>();
  private readonly contacts: Contact[] = [];
  private freed = false;

  constructor(options: PhysicsWorldOptions) {
    this.ppm = options.pixelsPerMeter ?? 50;
    this.world = new RAPIER.World({ x: 0, y: options.gravityY / this.ppm });
    this.queue = new RAPIER.EventQueue(true);
  }

  get bodyCount(): number {
    return this.world.bodies.len();
  }

  get colliderCount(): number {
    return this.world.colliders.len();
  }

  /** Масса шара заданного радиуса — для импульсов, не зависящих от размера. */
  ballMass(radiusPx: number, density = 1): number {
    const r = radiusPx / this.ppm;
    return Math.PI * r * r * density;
  }

  addStaticBox(x: number, y: number, width: number, height: number, options: ColliderOptions): PhysicsCollider {
    const ppm = this.ppm;
    const desc = RAPIER.ColliderDesc.cuboid(width / 2 / ppm, height / 2 / ppm).setTranslation(x / ppm, y / ppm);
    return this.attach(desc, options);
  }

  addStaticCircle(x: number, y: number, radius: number, options: ColliderOptions): PhysicsCollider {
    const ppm = this.ppm;
    const desc = RAPIER.ColliderDesc.ball(radius / ppm).setTranslation(x / ppm, y / ppm);
    return this.attach(desc, options);
  }

  addDynamicBall(x: number, y: number, radius: number, options: ColliderOptions & BodyOptions): PhysicsBody {
    const ppm = this.ppm;
    const bodyDesc = RAPIER.RigidBodyDesc.dynamic()
      .setTranslation(x / ppm, y / ppm)
      .setLinearDamping(options.linearDamping ?? 0)
      .setCcdEnabled(options.ccd ?? false)
      .setCanSleep(false);
    if (options.lockRotation) bodyDesc.lockRotations();
    const raw = this.world.createRigidBody(bodyDesc);
    const collider = this.attach(RAPIER.ColliderDesc.ball(radius / ppm), options, raw);
    const body = new PhysicsBody(this, raw, collider);
    this.bodies.add(body);
    return body;
  }

  removeCollider(collider: PhysicsCollider): void {
    if (!this.colliders.delete(collider.handle) || this.freed) return;
    this.world.removeCollider(collider.raw, true);
  }

  removeBody(body: PhysicsBody): void {
    if (!this.bodies.delete(body) || this.freed) return;
    this.colliders.delete(body.collider.handle);
    this.world.removeRigidBody(body.raw);
  }

  /**
   * Один фиксированный шаг. Возвращает контакты этого шага; массив
   * переиспользуется — не храните его между шагами.
   */
  step(dtSeconds: number): readonly Contact[] {
    for (const body of this.bodies) {
      body.prevX = body.x;
      body.prevY = body.y;
    }
    this.world.timestep = dtSeconds;
    this.world.step(this.queue);
    for (const body of this.bodies) body.sync();

    this.contacts.length = 0;
    this.queue.drainCollisionEvents((handle1, handle2, started) => {
      const a = this.colliders.get(handle1);
      const b = this.colliders.get(handle2);
      if (a && b) this.contacts.push({ a, b, started });
    });
    return this.contacts;
  }

  /** Нормаль контакта от a к b (мировые оси) или null, если контакта нет. */
  contactNormal(a: PhysicsCollider, b: PhysicsCollider): { x: number; y: number } | null {
    let result: { x: number; y: number } | null = null;
    this.world.contactPair(a.raw, b.raw, (manifold, flipped) => {
      if (result || manifold.numContacts() === 0) return;
      const n = manifold.normal();
      result = flipped ? { x: -n.x, y: -n.y } : { x: n.x, y: n.y };
    });
    return result;
  }

  /** Outward terrain normal for a right-side-up sphere supported by a solid platform. */
  supportingNormal(collider: PhysicsCollider): { x: number; y: number } | undefined {
    let best: { x: number; y: number } | undefined;
    this.world.contactPairsWith(collider.raw, (other) => {
      if (this.colliders.get(other.handle)?.label !== 'platform' || other.isSensor()) return;
      this.world.contactPair(collider.raw, other, (manifold, flipped) => {
        if (manifold.numSolverContacts() === 0) return;
        const normal = manifold.normal();
        const outward = flipped ? 1 : -1;
        const y = normal.y * outward;
        if (y < (best?.y ?? -0.5)) best = { x: normal.x * outward, y };
      });
    });
    return best;
  }

  destroy(): void {
    if (this.freed) return;
    this.freed = true;
    this.bodies.clear();
    this.colliders.clear();
    this.queue.free();
    this.world.free();
  }

  private attach(desc: RAPIER.ColliderDesc, options: ColliderOptions, parent?: RAPIER.RigidBody): PhysicsCollider {
    desc
      .setSensor(options.sensor ?? false)
      .setFriction(options.friction ?? 0.5)
      .setRestitution(options.restitution ?? 0)
      .setDensity(options.density ?? 1)
      .setCollisionGroups(interactionGroups(options.membership, options.filter));
    if (options.frictionCombine) desc.setFrictionCombineRule(COMBINE[options.frictionCombine]);
    if (options.restitutionCombine) desc.setRestitutionCombineRule(COMBINE[options.restitutionCombine]);
    if (options.events) desc.setActiveEvents(RAPIER.ActiveEvents.COLLISION_EVENTS);
    const raw = this.world.createCollider(desc, parent);
    const collider = new PhysicsCollider(this, raw, options.label, options.data);
    this.colliders.set(raw.handle, collider);
    return collider;
  }
}
