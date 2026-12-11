import Phaser from 'phaser';
import { VIEW_HEIGHT } from './constants';
import { GARDEN_MODE, START_WIDTH } from '../art/gardenMode';
import { BootScene } from '../scenes/BootScene';
import { GameScene } from '../scenes/GameScene';
import { HUDScene } from '../scenes/HUDScene';

export const GAME_CONFIG: Phaser.Types.Core.GameConfig = {
  type: Phaser.AUTO,
  parent: 'game',
  width: START_WIDTH,
  height: VIEW_HEIGHT,
  backgroundColor: GARDEN_MODE ? 'rgba(0,0,0,0)' : '#c8d3c8',
  transparent: GARDEN_MODE,
  scale: {
    mode: Phaser.Scale.FIT,
    autoCenter: Phaser.Scale.CENTER_BOTH,
  },
  physics: {
    default: 'matter',
    matter: {
      gravity: { x: 0, y: 1 },
      debug: false,
      // Фиксированный шаг вызывает GameScene вручную через PhysicsClock.
      autoUpdate: false,
      positionIterations: 8,
      velocityIterations: 6,
    },
  },
  scene: [BootScene, GameScene, HUDScene],
};
