import Phaser from 'phaser';
import { preloadEclipseRoute } from '../art/EclipseRoute';
import { GARDEN_MODE } from '../art/gardenMode';
import { GLASS_ART, GLASS_URL } from '../art/GlassDuo';
import { createTextures } from '../art/textures';
import { GameEventBus } from '../core/Events';
import { DEFAULT_SEED, Rng } from '../core/Rng';

export class BootScene extends Phaser.Scene {
  constructor() {
    super('Boot');
  }

  preload(): void {
    if (GARDEN_MODE) {
      this.load.image(GLASS_ART, GLASS_URL);
      preloadEclipseRoute(this);
    }
  }

  create(): void {
    createTextures(this);
    this.registry.set('events', new GameEventBus());
    this.registry.set('rng', new Rng(DEFAULT_SEED));

    // HUD должен быть создан до Game: иначе Game.emitHud() некому слушать.
    if (!GARDEN_MODE) this.scene.launch('HUD');
    this.scene.start('Game');
  }
}
