import Phaser from 'phaser';
import { createTextures } from '../art/textures';

export class BootScene extends Phaser.Scene {
  constructor() {
    super('Boot');
  }

  create(): void {
    createTextures(this);
    // HUD должен быть создан до Game: иначе Game.emitHud() некому слушать.
    this.scene.launch('HUD');
    this.scene.start('Game');
  }
}
