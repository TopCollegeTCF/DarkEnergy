import { Graphics, Sprite, type Texture } from 'pixi.js';
import { CATEGORY_CLONE, CLONE_FILTER } from '../core/Collision';
import { clamp, Ease, lerp } from '../core/math';
import type { PhysicsBody, PhysicsWorld } from '../core/physics/PhysicsWorld';
import { FIXED_STEP_S } from '../core/PhysicsClock';
import type { SceneContext } from '../core/scene/Scene';
import { PHYSICS } from '../game/config';
import { animationFrames, frameIndex, timing } from '../game/animations/animations';
import { limitUpwardMotion } from '../game/flightCeiling';
import type { CloneState } from '../state/CloneState';

export { CATEGORY_CLONE, CATEGORY_SENSOR, CATEGORY_TERRAIN } from '../core/Collision';

export const MAX_MEMBERS = 24;
export const CLONY_LABEL = 'clony';
const PARK = -1000;
/** Скорости в «пикселях за шаг» — в этих единицах настраивалась анимация. */
const MAX_SPEED_X_PER_STEP = PHYSICS.maxDriftSpeed * FIXED_STEP_S;

export interface ClonyPose {
  x: number;
  y: number;
  size: number;
  scaleX: number;
  scaleY: number;
  rotation: number;
  alpha: number;
  cube: number;
}

export class Clony {
  readonly body: PhysicsBody;
  readonly sprite: Sprite;
  readonly pose: ClonyPose = { x: 0, y: 0, size: 1, scaleX: 1, scaleY: 1, rotation: 0, alpha: 1, cube: 0 };
  private readonly wings: Sprite;
  private readonly cubeShell?: Graphics;
  private readonly idleFrames: readonly Texture[];
  private readonly flapFrames: readonly Texture[];
  private readonly phase: number;
  private age = 0;
  private spin = 0;
  /** Масса клона размера 1: импульсы считаются от неё, крупный клон тяжелее. */
  private readonly referenceMass: number;
  private flapAge = Infinity;
  private impactAge = Infinity;
  private impactStrength = 0;
  private impactDirection = 0;
  private wallImpact = false;
  private tilt = 0;
  private sizeAge = Infinity;
  private sizeFrom = 1;
  private birthAge = Infinity;
  private readonly birthOffset = { x: 0, y: 0 };
  private arrival: Readonly<ClonyPose> | undefined;
  incomingY = 0;
  incomingX = 0;

  constructor(
    ctx: SceneContext,
    private readonly world: PhysicsWorld,
    texture: Texture,
    x: number,
    y: number,
    readonly state: CloneState,
    private readonly glass: boolean,
    private readonly scrollSpeed = 1,
  ) {
    this.referenceMass = world.ballMass(PHYSICS.cloneRadius);
    this.body = world.addDynamicBall(x, y, PHYSICS.cloneRadius * state.size, {
      label: CLONY_LABEL,
      data: this,
      membership: CATEGORY_CLONE,
      filter: CLONE_FILTER,
      friction: 0,
      restitution: 0,
      // Matter: трение — минимум пары, упругость — максимум пары.
      frictionCombine: 'min',
      restitutionCombine: 'max',
      linearDamping: PHYSICS.linearDamping,
      lockRotation: true,
      ccd: true,
      events: true,
    });
    this.idleFrames = animationFrames(ctx.engine, 'clony_idle');
    this.flapFrames = animationFrames(ctx.engine, 'clony_flap');
    this.phase = Math.abs(Math.round(x * 13 + y * 7)) % 6;
    this.wings = ctx.add('actors', new Sprite(this.idleFrames[0]));
    this.wings.anchor.set(0.5);
    this.sprite = ctx.add('actors', new Sprite(texture));
    if (!glass) {
      this.cubeShell = ctx.add('actors', new Graphics());
      this.cubeShell.roundRect(-15, -15, 30, 30, 4)
        .fill({ color: 0xb7d8df, alpha: 0.26 }).stroke({ color: 0xa2e8eb, width: 2 });
    }
    this.sprite.anchor.set(0.5);
    this.sprite.visible = !glass;
    this.resetPose(x, y);
    this.syncState();
  }

  /** Возврат из пула: включаем тело и переставляем без интерполяции. */
  activate(x: number, y: number): void {
    this.body.setEnabled(true);
    this.body.collider.setGroups(CATEGORY_CLONE, CLONE_FILTER);
    this.body.teleport(x, y);
    this.body.setVelocity(0, 0);
    this.sprite.visible = !this.glass;
    this.syncState();
    this.resetPose(x, y);
  }

  /** В пул: выключаем тело целиком (не участвует в шаге Rapier), спрайт прячем. */
  deactivate(): void {
    this.sprite.visible = false;
    this.wings.visible = false;
    if (this.cubeShell) this.cubeShell.visible = false;
    this.body.setVelocity(0, 0);
    this.body.teleport(PARK, PARK);
    this.body.setEnabled(false);
  }

  flap(): void {
    this.body.applyImpulse(0, this.referenceMass * PHYSICS.flapDeltaV);
    this.flapAge = 0;
  }

  beginStep(): void {
    this.incomingY = this.velocityY;
    this.incomingX = this.velocityX;
  }

  /** Фиксированный шаг: тяга, дрейф вправо, ограничение вертикальной скорости. */
  update(holding: boolean): void {
    const body = this.body;
    if (body.vy > PHYSICS.maxSpeedY) body.setVelocityY(PHYSICS.maxSpeedY);
    if (body.vy < -PHYSICS.maxSpeedY) body.setVelocityY(-PHYSICS.maxSpeedY);

    const dt = FIXED_STEP_S;
    if (holding) {
      body.applyImpulse(0, this.referenceMass * PHYSICS.holdAccel * this.state.timeScale * dt);
    }
    if (this.velocityX < MAX_SPEED_X_PER_STEP * this.scrollSpeed * this.state.speed) {
      body.applyImpulse(this.referenceMass * PHYSICS.driftAccel * this.scrollSpeed * this.state.speed * dt, 0);
    }
  }

  constrainCeiling(garden: boolean): void {
    const motion = limitUpwardMotion(this.y, this.velocityY, this.state.size, garden);
    if (!motion) return;
    this.impact(-1, -this.velocityY);
    if (motion.y !== this.y) this.body.setPosition(this.x, motion.y);
    if (motion.velocityY !== this.velocityY) this.body.setVelocityY(motion.velocityY / FIXED_STEP_S);
  }

  impact(direction: number, speed: number, wall = false): void {
    if (speed < 2 || this.impactAge < 90) return;
    this.impactAge = 0;
    this.impactStrength = clamp(speed / 10, 0.3, 1);
    this.impactDirection = direction;
    this.wallImpact = wall;
  }

  emergeFrom(parent: Clony): void {
    this.birthOffset.x = parent.pose.x - this.x;
    this.birthOffset.y = parent.pose.y - this.y;
    this.birthAge = 0;
    this.render(0, 0);
  }

  animateSize(): void {
    this.sizeFrom = this.pose.size;
    this.sizeAge = 0;
  }

  /** Кадр: интерполяция между шагами физики и «живая» поза (взмах, удар, рождение). */
  render(alpha: number, delta: number): void {
    const dt = Math.min(delta, 50);
    this.age += dt;
    this.spin += this.state.roll * dt * 0.008;
    this.flapAge += dt;
    this.impactAge += dt;
    this.sizeAge += dt;
    this.birthAge += dt;
    const flap = Math.sin(Math.PI * Math.min(this.flapAge / timing.clony_flap, 1));
    const progress = Math.min(this.impactAge / timing.clony_impact, 1);
    const squash = Math.sin(progress * Math.PI * 2) * (1 - progress) ** 2 * this.impactStrength;
    const tiltTarget = clamp(this.velocityY * 0.021, -0.22, 0.22);
    this.tilt = lerp(this.tilt, tiltTarget, 1 - Math.exp(-dt / 85));

    const age = Math.min(this.birthAge / timing.clony_birth, 1);
    const birth = Ease.backOut(age, 0.9);
    const resize = Math.min(this.sizeAge / timing.clony_resize, 1);
    const pose = this.pose;
    pose.size = lerp(this.sizeFrom, this.state.size, Ease.backOut(resize, 1.15));
    pose.x = this.body.lerpX(alpha) + this.birthOffset.x * (1 - birth);
    pose.y = this.body.lerpY(alpha) + this.birthOffset.y * (1 - birth);
    pose.scaleX = 1 - 0.13 * flap + (this.wallImpact ? -0.54 : 0.42) * squash;
    pose.scaleY = 1 + 0.21 * flap + (this.wallImpact ? 0.42 : -0.54) * squash;
    pose.rotation = this.tilt - 0.12 * flap + 0.16 * squash * this.impactDirection + this.spin;
    pose.scaleX *= 0.22 + 0.78 * birth;
    pose.scaleY *= 0.4 + 0.6 * birth;
    pose.alpha = clamp(birth, 0, 1);
    pose.cube = lerp(pose.cube, this.state.isCube ? 1 : 0, 1 - Math.exp(-dt / 85));
    this.drawPose();
  }

  arriveAt(x: number, y: number, progress: number, index: number): void {
    this.arrival ??= { ...this.pose };
    const from = this.arrival;
    const fly = Ease.sineInOut(progress);
    const arc = Math.sin(Math.PI * fly);
    const side = index % 2 === 0 ? 1 : -1;
    const pose = this.pose;
    pose.x = lerp(from.x, x, fly) + side * 28 * arc;
    pose.y = lerp(from.y, y, fly) - (34 + (index % 4) * 13) * arc;
    pose.rotation = from.rotation + side * fly * Math.PI * 0.75;
    pose.size = from.size;
    pose.scaleX = lerp(from.scaleX, 0.12, fly) + 0.2 * arc;
    pose.scaleY = lerp(from.scaleY, 0.12, fly) - 0.22 * arc;
    pose.alpha = from.alpha * (1 - Ease.sineIn(Math.max(0, (progress - 0.62) / 0.38)));
    this.drawPose();
  }

  get velocityY(): number {
    return this.body.vy * FIXED_STEP_S;
  }

  get velocityX(): number {
    return this.body.vx * FIXED_STEP_S;
  }

  get x(): number {
    return this.body.x;
  }

  get y(): number {
    return this.body.y;
  }

  syncState(): void {
    this.body.collider.setRadius(PHYSICS.cloneRadius * this.state.size);
    this.body.collider.setRestitution(this.state.bouncy ? 0.9 : 0);
    // Обычная сфера скользит по полу; липкость — намеренное исключение.
    this.body.collider.setFriction(this.state.sticky ? 0.9 : 0);
  }

  destroy(): void {
    this.world.removeBody(this.body);
    if (!this.sprite.destroyed) this.sprite.destroy();
    if (!this.wings.destroyed) this.wings.destroy();
    this.cubeShell?.destroy();
  }

  private drawPose(): void {
    const { pose, sprite } = this;
    sprite.position.set(pose.x, pose.y);
    sprite.scale.set(pose.size * pose.scaleX, pose.size * pose.scaleY);
    sprite.rotation = pose.rotation;
    sprite.alpha = pose.alpha;
    sprite.tint = this.state.sticky ? 0x9fe5bc : this.state.bouncy ? 0xffc28e : 0xffffff;
    const activeFlap = this.flapAge < timing.clony_flap;
    const frame = activeFlap ? this.flapFrames[frameIndex('clony_flap', this.flapAge)]
      : this.idleFrames[frameIndex('clony_idle', this.age, this.phase)];
    if (frame) this.wings.texture = frame;
    this.wings.visible = Boolean(frame);
    this.wings.position.copyFrom(sprite.position);
    const wingSize = (this.glass ? 1.15 : 0.77) * pose.size;
    this.wings.scale.set(wingSize * pose.scaleX, wingSize * pose.scaleY * (this.velocityY > 2 && !activeFlap ? 0.38 : 1));
    this.wings.rotation = pose.rotation;
    this.wings.tint = sprite.tint;
    this.wings.alpha = pose.alpha * 0.78;
    if (this.cubeShell) {
      this.cubeShell.visible = pose.cube > 0.02;
      this.cubeShell.position.copyFrom(sprite.position);
      this.cubeShell.scale.copyFrom(sprite.scale);
      this.cubeShell.rotation = pose.rotation;
      this.cubeShell.alpha = pose.cube * pose.alpha;
    }
  }

  private resetPose(x: number, y: number): void {
    this.flapAge = this.impactAge = Infinity;
    this.sizeAge = this.birthAge = Infinity;
    this.sizeFrom = this.state.size;
    this.birthOffset.x = this.birthOffset.y = 0;
    this.arrival = undefined;
    this.tilt = 0;
    this.age = this.spin = 0;
    this.pose.cube = Number(this.state.isCube);
    this.incomingY = 0;
    this.incomingX = 0;
    this.pose.x = x;
    this.pose.y = y;
    this.render(0, 0);
  }
}
