import type { Texture } from 'pixi.js';
import type { PhysicsWorld } from '../core/physics/PhysicsWorld';
import { Pool } from '../core/Pool';
import type { Rng } from '../core/Rng';
import type { SceneContext } from '../core/scene/Scene';
import type { PowerUpType } from '../../../game/levels/schema';
import { applyPowerUp, createCloneState, type CloneState } from '../state/CloneState';
import { Clony, MAX_MEMBERS } from './Clony';

/** Стая клонов: все участники разделяют одно состояние эффектов. */
export class CloneGroup {
  private readonly members: Clony[] = [];
  private readonly pool: Pool<Clony, [number, number]>;
  readonly state: CloneState = createCloneState();
  deaths = 0;

  constructor(
    ctx: SceneContext,
    world: PhysicsWorld,
    texture: Texture,
    private readonly rng: Rng,
    spawnX: number,
    spawnY: number,
    glass: boolean,
    scrollSpeed = 1,
  ) {
    this.pool = new Pool<Clony, [number, number]>({
      create: (x, y) => new Clony(ctx, world, texture, x, y, this.state, glass, scrollSpeed),
      reset: (clone, x, y) => clone.activate(x, y),
      release: (clone) => clone.deactivate(),
      dispose: (clone) => clone.destroy(),
    }, MAX_MEMBERS);
    this.acquire(spawnX, spawnY);
  }

  get all(): readonly Clony[] {
    return this.members;
  }

  get size(): number {
    return this.members.length;
  }

  get pooledCount(): number {
    return this.pool.freeCount;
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
    const members = this.members;
    for (let i = 0; i < members.length; i++) {
      const a = members[i]!;
      for (let j = i + 1; j < members.length; j++) {
        const b = members[j]!;
        const dx = a.x - b.x;
        const dy = a.y - b.y;
        max = Math.max(max, dx * dx + dy * dy);
      }
    }
    return Math.sqrt(max);
  }

  flap(portal: { x: number; y: number }): void {
    for (const member of this.members) member.flap(portal);
  }

  update(holding: boolean, portal: { x: number; y: number }): void {
    for (const member of this.members) {
      member.beginStep();
      member.update(holding, portal);
    }
  }

  apply(type: PowerUpType): void {
    const previousSize = this.state.size;
    applyPowerUp(this.state, type);

    if (type === 'duplicate' || type === 'super-clone') {
      const leader = this.members[0];
      if (leader) {
        const jitterX = this.rng.range(-8, 8);
        const jitterY = this.rng.range(-6, 6);
        const clone = this.acquire(leader.x - 22 + jitterX, leader.y + 12 + jitterY);
        clone?.emergeFrom(leader);
      }
    }

    for (const member of this.members) {
      member.syncState();
      if (previousSize !== this.state.size) member.animateSize();
    }
  }

  kill(member: Clony): void {
    const index = this.members.indexOf(member);
    if (index < 0) return;
    this.members.splice(index, 1);
    this.pool.release(member);
    this.deaths += 1;
  }

  destroy(): void {
    this.pool.destroy();
    this.members.length = 0;
  }

  private acquire(x: number, y: number): Clony | null {
    const clone = this.pool.acquire(x, y);
    if (clone) this.members.push(clone);
    return clone;
  }
}

export { MAX_MEMBERS };
