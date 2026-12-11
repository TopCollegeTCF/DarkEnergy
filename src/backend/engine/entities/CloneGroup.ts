import Phaser from 'phaser';
import { Clony, MAX_MEMBERS } from './Clony';
import { applyPowerUp, createCloneState, type CloneState } from '../state/CloneState';
import type { PowerUpType } from '../../../game/levels/schema';
import type { Rng } from '../core/Rng';

/** Стая клонов: все участники разделяют одно состояние эффектов. */
export class CloneGroup {
  private readonly members: Clony[] = [];
  private readonly pool: Clony[] = [];
  private readonly rng: Rng | undefined;
  readonly state: CloneState = createCloneState();
  deaths = 0;

  constructor(
    private readonly scene: Phaser.Scene,
    spawnX: number,
    spawnY: number,
  ) {
    this.rng = scene.registry.get('rng') as Rng | undefined;
    this.acquire(spawnX, spawnY);
  }

  get all(): readonly Clony[] {
    return this.members;
  }

  get size(): number {
    return this.members.length;
  }

  get pooledCount(): number {
    return this.pool.length;
  }

  get first(): Clony | undefined {
    return this.members[0];
  }

  get centroidX(): number {
    if (this.members.length === 0) return 0;
    return this.members.reduce((sum, member) => sum + member.x, 0) / this.members.length;
  }

  get centroidY(): number {
    if (this.members.length === 0) return 0;
    return this.members.reduce((sum, member) => sum + member.y, 0) / this.members.length;
  }

  /** Максимальное расстояние между клонами — нужно камере для zoom-out. */
  get spread(): number {
    let max = 0;
    for (let i = 0; i < this.members.length; i++) {
      for (let j = i + 1; j < this.members.length; j++) {
        const dx = this.members[i].x - this.members[j].x;
        const dy = this.members[i].y - this.members[j].y;
        max = Math.max(max, Math.sqrt(dx * dx + dy * dy));
      }
    }
    return max;
  }

  flap(portal: { x: number; y: number }): void {
    this.members.forEach((member) => member.flap(portal));
  }

  update(holding: boolean, portal: { x: number; y: number }): void {
    this.members.forEach((member) => member.update(holding, portal));
  }

  apply(type: PowerUpType): void {
    applyPowerUp(this.state, type);

    if ((type === 'duplicate' || type === 'super-clone') && this.members.length < MAX_MEMBERS) {
      const leader = this.members[0];
      if (leader) {
        const jitterX = this.rng?.range(-8, 8) ?? 0;
        const jitterY = this.rng?.range(-6, 6) ?? 0;
        this.acquire(leader.x - 22 + jitterX, leader.y + 12 + jitterY);
      }
    }

    this.members.forEach((member) => member.syncState());
  }

  kill(member: Clony): void {
    const index = this.members.indexOf(member);
    if (index < 0) return;
    member.deactivate();
    this.members.splice(index, 1);
    this.pool.push(member);
    this.deaths += 1;
  }

  destroy(): void {
    this.members.forEach((member) => member.destroy());
    this.pool.forEach((member) => member.destroy());
    this.members.length = 0;
    this.pool.length = 0;
  }

  private acquire(x: number, y: number): void {
    const reusable = this.pool.pop();
    if (reusable) {
      reusable.activate(x, y);
      this.members.push(reusable);
      return;
    }
    this.members.push(new Clony(this.scene, x, y, this.state));
  }
}

export { MAX_MEMBERS };
