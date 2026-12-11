import Phaser from 'phaser';
import { TEXTURES } from '../../../game/animations/textures';
import type { CloneState } from '../state/CloneState';
import { limitTopEdge } from '../core/LevelEdges';
import { portalCaptureStrength, portalPull } from '../gameplay/portals/pull';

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

  constructor(scene: Phaser.Scene, x: number, y: number, state: CloneState) {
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
    this.image.setDepth(10);
    this.syncState();
  }

  /** Возврат из пула: переставляем тело и снова включаем коллизии. */
  activate(x: number, y: number): void {
    this.image.setPosition(x, y);
    this.image.setActive(true).setVisible(true);
    this.image.setVelocity(0, 0);
    this.image.setAngularVelocity(0);
    this.image.setAngle(0);
    const body = this.body as unknown as MutableBody | null;
    if (body) {
      body.collisionFilter.mask = CLONE_MASK;
      body.isSensor = false;
    }
    this.syncState();
  }

  /** В пул: уводим тело за экран и выключаем коллизии, не удаляя сам объект. */
  deactivate(): void {
    this.image.setActive(false).setVisible(false);
    this.image.setVelocity(0, 0);
    this.image.setAngularVelocity(0);
    this.image.setPosition(PARK_X, PARK_X);
    const body = this.body as unknown as MutableBody | null;
    if (body) body.collisionFilter.mask = 0;
  }

  flap(portal: { x: number; y: number }): void {
    const control = 1 - portalCaptureStrength(this, portal);
    if (control > 0) this.image.applyForce(new Phaser.Math.Vector2(0, FLAP_FORCE * control));
  }

  update(holding: boolean, portal: { x: number; y: number }): void {
    const body = this.body;
    if (!body) return;

    const pull = portalPull(this, body.velocity, portal);
    const control = 1 - (pull?.strength ?? 0);
    if (pull) this.image.setVelocity(pull.velocity.x, pull.velocity.y);

    if (holding && control > 0) {
      this.image.applyForce(new Phaser.Math.Vector2(0, HOLD_FORCE * this.state.timeScale * control));
    }
    if (body.velocity.x < MAX_SPEED_X && control > 0) {
      this.image.applyForce(new Phaser.Math.Vector2(DRIFT_FORCE * this.state.speed * control, 0));
    }
    if (body.velocity.y > MAX_SPEED_Y) this.image.setVelocityY(MAX_SPEED_Y);
    if (body.velocity.y < -MAX_SPEED_Y) this.image.setVelocityY(-MAX_SPEED_Y);
  }

  constrainTopEdge(): void {
    const body = this.body;
    if (!body) return;
    const motion = limitTopEdge(this.y, body.velocity.y, this.state.size);
    if (!motion) return;
    if (motion.y !== this.y) this.image.setPosition(this.x, motion.y);
    if (motion.velocityY !== body.velocity.y) this.image.setVelocityY(motion.velocityY);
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
    this.image.setFriction(this.state.sticky ? 0.9 : 0);
  }

  destroy(): void {
    this.image.destroy();
  }
}
