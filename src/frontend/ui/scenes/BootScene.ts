import Phaser from 'phaser';
import { createTextures } from '../../../game/animations/textures';
import { GameEventBus } from '../../../backend/engine/core/Events';
import { DEFAULT_SEED, Rng } from '../../../backend/engine/core/Rng';

export class BootScene extends Phaser.Scene {
  constructor() {
    super('Boot');
  }

  create(): void {
    createTextures(this);
    this.registry.set('events', new GameEventBus());
    this.registry.set('rng', new Rng(DEFAULT_SEED));

    // HUD должен быть создан до Game: иначе Game.emitHud() некому слушать.
    this.scene.launch('HUD');
    this.scene.start('Game');
  }
}
