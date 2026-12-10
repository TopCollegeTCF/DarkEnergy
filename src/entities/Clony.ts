import Phaser from 'phaser';
import { TEXTURES } from '../art/textures';
import type { CloneState } from '../state/CloneState';

// Импульс и сила тяги подлежат тюнингу в Спринте 1 (задача A1).
const FLAP_FORCE = -0.012;
const HOLD_FORCE = -0.003;
const DRIFT_FORCE = 0.0004;
const MAX_MEMBERS = 24;

export class Clony {
  readonly image: Phaser.Physics.Matter.Image;
  readonly state: CloneState;

  constructor(scene: Phaser.Scene, x: number, y: number, state: CloneState) {
    this.state = state;
    this.image = scene.matter.add.image(x, y, TEXTURES.clony, undefined, {
      label: 'clony',
      frictionAir: 0.02,
      friction: 0.05,
      restitution: 0,
    });
    this.image.setCircle(14);
    this.image.setDepth(10);
    this.syncState();
  }

  flap(): void {
    this.image.applyForce(new Phaser.Math.Vector2(0, FLAP_FORCE));
  }

  update(holding: boolean): void {
    if (holding) {
      this.image.applyForce(new Phaser.Math.Vector2(0, HOLD_FORCE * this.state.timeScale));
    }

    const body = this.image.body as unknown as { velocity?: { x: number } } | null;
    if (body?.velocity && body.velocity.x < 2) {
      this.image.applyForce(new Phaser.Math.Vector2(DRIFT_FORCE * this.state.speed, 0));
    }
  }

  syncState(): void {
    this.image.setScale(this.state.size);
    this.image.setBounce(this.state.bouncy ? 0.9 : 0);
    this.image.setFriction(this.state.sticky ? 0.9 : 0.05);
  }

  destroy(): void {
    this.image.destroy();
  }
}

export { MAX_MEMBERS };
