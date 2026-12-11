import { Sprite, type Texture } from 'pixi.js';
import { CATEGORY_CLONE, CLONE_FILTER } from '../core/Collision';
import { clamp, Ease, lerp } from '../core/math';
import type { PhysicsBody, PhysicsWorld } from '../core/physics/PhysicsWorld';
import { FIXED_STEP_S } from '../core/PhysicsClock';
import { rollSpeed } from '../core/SurfaceRoll';
import { portalCaptureStrength, portalPull } from '../gameplay/portals/pull';
import type { SceneContext } from '../core/scene/Scene';
import { PHYSICS } from '../../../app/config';
import { limitUpwardMotion } from '../../../game/flightCeiling';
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
}

export class Clony {
  readonly body: PhysicsBody;
  readonly sprite: Sprite;
  readonly pose: ClonyPose = { x: 0, y: 0, size: 1, scaleX: 1, scaleY: 1, rotation: 0, alpha: 1 };
  /** Масса клона размера 1: импульсы считаются от неё, крупный клон тяжелее. */
  private readonly referenceMass: number;
  private flapAge = Infinity;
  private impactAge = Infinity;
  private impactStrength = 0;
  private impactDirection = 0;
  private tilt = 0;
  private spin = 0;
  private rollAngle = 0;
  private sizeAge = Infinity;
  private sizeFrom = 1;
  private birthAge = Infinity;
  private readonly birthOffset = { x: 0, y: 0 };
  private arrival: Readonly<ClonyPose> | undefined;
  incomingY = 0;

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
    this.sprite = ctx.add('actors', new Sprite(texture));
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
    this.body.setVelocity(0, 0);
    this.body.teleport(PARK, PARK);
    this.body.setEnabled(false);
  }

  flap(portal: { x: number; y: number }): void {
    const control = 1 - portalCaptureStrength(this, portal);
    if (control === 0) return;
    this.body.applyImpulse(0, this.referenceMass * PHYSICS.flapDeltaV * control);
    this.flapAge = 0;
  }

  beginStep(): void {
    this.incomingY = this.velocityY;
  }

  /** Фиксированный шаг: тяга, дрейф вправо, ограничение вертикальной скорости. */
  update(holding: boolean, portal: { x: number; y: number }): void {
    const body = this.body;
    const dt = FIXED_STEP_S;
    const pull = portalPull(this, { x: this.velocityX, y: this.velocityY }, portal);
    const control = 1 - (pull?.strength ?? 0);
    if (pull) body.setVelocity(pull.velocity.x / dt, pull.velocity.y / dt);
    if (body.vy > PHYSICS.maxSpeedY) body.setVelocityY(PHYSICS.maxSpeedY);
    if (body.vy < -PHYSICS.maxSpeedY) body.setVelocityY(-PHYSICS.maxSpeedY);

    if (holding && control > 0) {
      body.applyImpulse(0, this.referenceMass * PHYSICS.holdAccel * this.state.timeScale * dt * control);
    }
    const pace = this.scrollSpeed * this.state.speed;
    if (this.velocityX < MAX_SPEED_X_PER_STEP * pace && control > 0) {
      body.applyImpulse(this.referenceMass * PHYSICS.driftAccel * pace * dt * control, 0);
    }
  }

  updateRolling(): void {
    const direction = this.state.roll;
    const normal = direction === 0 ? this.world.supportingNormal(this.body.collider) : undefined;
    this.spin = rollSpeed(
      this.spin, { x: this.velocityX, y: this.velocityY }, PHYSICS.cloneRadius * this.state.size, normal, direction,
    );
    this.rollAngle = (this.rollAngle + this.spin) % (2 * Math.PI);
  }

  constrainCeiling(garden: boolean): void {
    const motion = limitUpwardMotion(this.y, this.velocityY, this.state.size, garden);
    if (!motion) return;
    this.impact(-1, -this.velocityY);
    if (motion.y !== this.y) this.body.setPosition(this.x, motion.y);
    if (motion.velocityY !== this.velocityY) this.body.setVelocityY(motion.velocityY / FIXED_STEP_S);
  }

  impact(direction: number, speed: number): void {
    if (speed < 2 || this.impactAge < 90) return;
    this.impactAge = 0;
    this.impactStrength = clamp(speed / 10, 0.3, 1);
    this.impactDirection = direction;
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
    this.flapAge += dt;
    this.impactAge += dt;
    this.sizeAge += dt;
    this.birthAge += dt;
    const flap = Math.sin(Math.PI * Math.min(this.flapAge / 210, 1));
    const progress = Math.min(this.impactAge / 260, 1);
    const squash = Math.sin(progress * Math.PI * 2) * (1 - progress) ** 2 * this.impactStrength;
    const tiltTarget = clamp(this.velocityY * 0.021, -0.22, 0.22);
    this.tilt = lerp(this.tilt, tiltTarget, 1 - Math.exp(-dt / 85));

    const birth = Ease.cubicOut(Math.min(this.birthAge / 420, 1));
    const resize = Math.min(this.sizeAge / 430, 1);
    const pose = this.pose;
    pose.size = lerp(this.sizeFrom, this.state.size, Ease.backOut(resize, 1.15));
    pose.x = this.body.lerpX(alpha) + this.birthOffset.x * (1 - birth);
    pose.y = this.body.lerpY(alpha) + this.birthOffset.y * (1 - birth);
    pose.scaleX = 1 - 0.13 * flap + 0.42 * squash;
    pose.scaleY = 1 + 0.21 * flap - 0.54 * squash;
    pose.rotation = this.rollAngle - this.spin * (1 - alpha)
      + this.tilt - 0.12 * flap + 0.16 * squash * this.impactDirection;
    pose.scaleX *= 0.22 + 0.78 * birth;
    pose.scaleY *= 0.4 + 0.6 * birth;
    pose.alpha = birth;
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
  }

  private drawPose(): void {
    const { pose, sprite } = this;
    sprite.position.set(pose.x, pose.y);
    sprite.scale.set(pose.size * pose.scaleX, pose.size * pose.scaleY);
    sprite.rotation = pose.rotation;
    sprite.alpha = pose.alpha;
  }

  private resetPose(x: number, y: number): void {
    this.flapAge = this.impactAge = Infinity;
    this.sizeAge = this.birthAge = Infinity;
    this.sizeFrom = this.state.size;
    this.birthOffset.x = this.birthOffset.y = 0;
    this.arrival = undefined;
    this.tilt = this.spin = this.rollAngle = 0;
    this.incomingY = 0;
    this.pose.x = x;
    this.pose.y = y;
    this.render(0, 0);
  }
}
