import Phaser from 'phaser';
import { TEXTURES } from '../art/textures';
import { limitUpwardMotion } from '../game/flightCeiling';
import type { CloneState } from '../state/CloneState';

// Импульс и сила тяги подлежат тюнингу в Спринте 1 (задача A1).
const FLAP_FORCE = -0.012;
const HOLD_FORCE = -0.003;
const DRIFT_FORCE = 0.0004;
const MAX_SPEED_X = 5;
const MAX_SPEED_Y = 11;
export const MAX_MEMBERS = 24;
const PARK_X = -1000;

/** Маска: клоны сталкиваются с рельефом, но не друг с другом. */
export const CATEGORY_CLONE = 0x0002;
export const CATEGORY_TERRAIN = 0x0004;
export const CATEGORY_SENSOR = 0x0008;
const CLONE_MASK = CATEGORY_TERRAIN | CATEGORY_SENSOR;

interface MutableBody {
  collisionFilter: { mask: number };
  isSensor: boolean;
}

export class Clony {
  readonly image: Phaser.Physics.Matter.Image;
  readonly state: CloneState;
  readonly sprite: Phaser.GameObjects.Image;
  readonly pose = { x: 0, y: 0, size: 1, scaleX: 1, scaleY: 1, rotation: 0, alpha: 1 };
  private readonly previous = new Phaser.Math.Vector2();
  private flapAge = Infinity;
  private impactAge = Infinity;
  private impactStrength = 0;
  private impactDirection = 0;
  private tilt = 0;
  private sizeAge = Infinity;
  private sizeFrom = 1;
  private birthAge = Infinity;
  private readonly birthOffset = new Phaser.Math.Vector2();
  private arrival?: Readonly<Clony['pose']>;
  incomingY = 0;

  constructor(scene: Phaser.Scene, x: number, y: number, state: CloneState, private readonly glass: boolean) {
    this.state = state;
    this.image = scene.matter.add.image(x, y, TEXTURES.clony, undefined, {
      shape: { type: 'circle', radius: 14 },
      label: 'clony',
      frictionAir: 0.02,
      friction: 0,
      restitution: 0,
      collisionFilter: {
        category: CATEGORY_CLONE,
        mask: CLONE_MASK,
      },
    });
    this.image.setVisible(false);
    this.sprite = scene.add.image(x, y, TEXTURES.clony).setDepth(10).setVisible(!glass);
    this.resetPose(x, y);
    this.syncState();
  }

  /** Возврат из пула: переставляем тело и снова включаем коллизии. */
  activate(x: number, y: number): void {
    this.image.setPosition(x, y);
    this.image.setActive(true);
    this.sprite.setVisible(!this.glass);
    this.image.setVelocity(0, 0);
    this.image.setAngularVelocity(0);
    this.image.setAngle(0);
    const body = this.body as unknown as MutableBody | null;
    if (body) {
      body.collisionFilter.mask = CLONE_MASK;
      body.isSensor = false;
    }
    this.syncState();
    this.resetPose(x, y);
  }

  /** В пул: уводим тело за экран и выключаем коллизии, не удаляя сам объект. */
  deactivate(): void {
    this.image.setActive(false).setVisible(false);
    this.sprite.setVisible(false);
    this.image.setVelocity(0, 0);
    this.image.setAngularVelocity(0);
    this.image.setPosition(PARK_X, PARK_X);
    const body = this.body as unknown as MutableBody | null;
    if (body) body.collisionFilter.mask = 0;
  }

  flap(): void {
    this.image.applyForce(new Phaser.Math.Vector2(0, FLAP_FORCE));
    this.flapAge = 0;
  }

  beginStep(): void {
    this.previous.set(this.x, this.y);
    this.incomingY = this.velocityY;
  }

  impact(direction: number, speed: number): void {
    if (speed < 2 || this.impactAge < 90) return;
    this.impactAge = 0;
    this.impactStrength = Phaser.Math.Clamp(speed / 10, 0.3, 1);
    this.impactDirection = direction;
  }

  emergeFrom(parent: Clony): void {
    this.birthOffset.set(parent.pose.x - this.x, parent.pose.y - this.y);
    this.birthAge = 0;
    this.render(0, 0);
  }

  animateSize(): void {
    this.sizeFrom = this.pose.size;
    this.sizeAge = 0;
  }

  render(fraction: number, delta: number): void {
    const dt = Math.min(delta, 50);
    this.flapAge += dt;
    this.impactAge += dt;
    this.sizeAge += dt;
    this.birthAge += dt;
    const flap = Math.sin(Math.PI * Math.min(this.flapAge / 210, 1));
    const progress = Math.min(this.impactAge / 260, 1);
    const squash = Math.sin(progress * Math.PI * 2) * (1 - progress) ** 2 * this.impactStrength;
    const tiltTarget = Phaser.Math.Clamp(this.velocityY * 0.021, -0.22, 0.22);
    this.tilt = Phaser.Math.Linear(this.tilt, tiltTarget, 1 - Math.exp(-dt / 85));

    const birth = Phaser.Math.Easing.Cubic.Out(Math.min(this.birthAge / 420, 1));
    const resize = Math.min(this.sizeAge / 430, 1);
    this.pose.size = Phaser.Math.Linear(this.sizeFrom, this.state.size, Phaser.Math.Easing.Back.Out(resize, 1.15));
    this.pose.x = Phaser.Math.Linear(this.previous.x, this.x, fraction) + this.birthOffset.x * (1 - birth);
    this.pose.y = Phaser.Math.Linear(this.previous.y, this.y, fraction) + this.birthOffset.y * (1 - birth);
    this.pose.scaleX = 1 - 0.13 * flap + 0.42 * squash;
    this.pose.scaleY = 1 + 0.21 * flap - 0.54 * squash;
    this.pose.rotation = this.tilt - 0.12 * flap + 0.16 * squash * this.impactDirection;
    this.pose.scaleX *= 0.22 + 0.78 * birth;
    this.pose.scaleY *= 0.4 + 0.6 * birth;
    this.pose.alpha = birth;
    this.drawPose();
  }

  arriveAt(x: number, y: number, progress: number, index: number): void {
    this.arrival ??= { ...this.pose };
    const fly = Phaser.Math.Easing.Sine.InOut(progress);
    const arc = Math.sin(Math.PI * fly);
    const side = index % 2 === 0 ? 1 : -1;
    this.pose.x = Phaser.Math.Linear(this.arrival.x, x, fly) + side * 28 * arc;
    this.pose.y = Phaser.Math.Linear(this.arrival.y, y, fly) - (34 + index % 4 * 13) * arc;
    this.pose.rotation = this.arrival.rotation + side * fly * Math.PI * 0.75;
    this.pose.size = this.arrival.size;
    this.pose.scaleX = Phaser.Math.Linear(this.arrival.scaleX, 0.12, fly) + 0.2 * arc;
    this.pose.scaleY = Phaser.Math.Linear(this.arrival.scaleY, 0.12, fly) - 0.22 * arc;
    this.pose.alpha = this.arrival.alpha * (1 - Phaser.Math.Easing.Sine.In(Math.max(0, (progress - 0.62) / 0.38)));
    this.drawPose();
  }

  private drawPose(): void {
    this.sprite.setPosition(this.pose.x, this.pose.y)
      .setScale(this.pose.size * this.pose.scaleX, this.pose.size * this.pose.scaleY)
      .setRotation(this.pose.rotation).setAlpha(this.pose.alpha);
  }

  private resetPose(x: number, y: number): void {
    this.previous.set(x, y);
    this.flapAge = this.impactAge = Infinity;
    this.sizeAge = this.birthAge = Infinity;
    this.sizeFrom = this.state.size;
    this.arrival = undefined;
    this.tilt = 0;
    this.incomingY = 0;
    this.render(0, 0);
  }

  update(holding: boolean): void {
    if (holding) {
      this.image.applyForce(new Phaser.Math.Vector2(0, HOLD_FORCE * this.state.timeScale));
    }

    const body = this.image.body as unknown as {
      velocity: { x: number; y: number };
    } | null;

    if (!body) return;

    if (body.velocity.x < MAX_SPEED_X) {
      this.image.applyForce(new Phaser.Math.Vector2(DRIFT_FORCE * this.state.speed, 0));
    }

    if (body.velocity.y > MAX_SPEED_Y) {
      this.image.setVelocityY(MAX_SPEED_Y);
    }
    if (body.velocity.y < -MAX_SPEED_Y) {
      this.image.setVelocityY(-MAX_SPEED_Y);
    }
  }

  constrainCeiling(garden: boolean): void {
    const body = this.image.body as unknown as { velocity: { y: number } } | null;
    if (!body) return;
    const motion = limitUpwardMotion(this.y, body.velocity.y, this.state.size, garden);
    if (!motion) return;
    this.impact(-1, -body.velocity.y);
    if (motion.y !== this.y) this.image.setPosition(this.x, motion.y);
    if (motion.velocityY !== body.velocity.y) this.image.setVelocityY(motion.velocityY);
  }

  get velocityY(): number {
    const body = this.image.body as unknown as { velocity: { y: number } } | null;
    return body?.velocity.y ?? 0;
  }

  get velocityX(): number {
    const body = this.image.body as unknown as { velocity: { x: number } } | null;
    return body?.velocity.x ?? 0;
  }

  get x(): number {
    return this.image.x;
  }

  get y(): number {
    return this.image.y;
  }

  get body(): Phaser.Physics.Matter.Image['body'] {
    return this.image.body;
  }

  syncState(): void {
    this.image.setScale(this.state.size);
    this.image.setBounce(this.state.bouncy ? 0.9 : 0);
    // A normal sphere glides along the floor; sticky is the deliberate exception.
    this.image.setFriction(this.state.sticky ? 0.9 : 0);
  }

  destroy(): void {
    this.sprite.destroy();
    this.image.destroy();
  }
}
