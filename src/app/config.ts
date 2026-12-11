import Phaser from 'phaser';
import { VIEW_HEIGHT, VIEW_WIDTH } from './constants';
import { BootScene } from '../frontend/ui/scenes/BootScene';
import { GameScene } from '../backend/engine/scenes/GameScene';
import { HUDScene } from '../frontend/ui/scenes/HUDScene';

export const GAME_CONFIG: Phaser.Types.Core.GameConfig = {
  type: Phaser.AUTO,
  parent: 'game',
  width: VIEW_WIDTH,
  height: VIEW_HEIGHT,
  backgroundColor: '#c8d3c8',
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
