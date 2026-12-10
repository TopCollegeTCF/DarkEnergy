import Phaser from 'phaser';
import type { FlapController } from './FlapController';
import type { ReplayData } from './Replay';

/** Проигрывает записанный ввод по таймлайну сцены. */
export class ReplayPlayer {
  constructor(
    private readonly scene: Phaser.Scene,
    private readonly controller: FlapController,
    private readonly data: ReplayData,
  ) {}

  start(): void {
    for (const event of this.data.events) {
      this.scene.time.delayedCall(Math.max(0, event.t), () => {
        if (event.action === 'down') this.controller.injectDown();
        else this.controller.injectUp();
      });
    }
  }
}
