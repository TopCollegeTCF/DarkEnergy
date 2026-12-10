import Phaser from 'phaser';
import { Clony, MAX_MEMBERS } from './Clony';
import { applyPowerUp, createCloneState, type CloneState } from '../state/CloneState';
import type { PowerUpType } from '../levels/schema';

/** Стая клонов: все участники разделяют одно состояние эффектов. */
export class CloneGroup {
  private readonly members: Clony[] = [];
  readonly state: CloneState = createCloneState();
  deaths = 0;

  constructor(
    private readonly scene: Phaser.Scene,
    spawnX: number,
    spawnY: number,
  ) {
    this.members.push(new Clony(scene, spawnX, spawnY, this.state));
  }

  get all(): readonly Clony[] {
    return this.members;
  }

  get first(): Clony | undefined {
    return this.members[0];
  }

  get size(): number {
    return this.members.length;
  }

  flap(): void {
    this.members.forEach((member) => member.flap());
  }

  update(holding: boolean): void {
    this.members.forEach((member) => member.update(holding));
  }

  apply(type: PowerUpType): void {
    applyPowerUp(this.state, type);

    if ((type === 'duplicate' || type === 'super-clone') && this.members.length < MAX_MEMBERS) {
      const leader = this.members[0];
      if (leader) {
        this.members.push(
          new Clony(this.scene, leader.image.x - 22, leader.image.y + 12, this.state),
        );
      }
    }

    this.members.forEach((member) => member.syncState());
  }

  kill(member: Clony): void {
    const index = this.members.indexOf(member);
    if (index < 0) return;
    member.destroy();
    this.members.splice(index, 1);
    this.deaths += 1;
  }
}
