import './game/garden.css';
import Phaser from 'phaser';
import { ForestAtmosphere, type CameraMotion } from './art/ForestAtmosphere';
import { GARDEN_MODE, gardenViewportWidth } from './art/gardenMode';
import { GAME_CONFIG } from './game/config';
import { VIEW_HEIGHT } from './game/constants';

document.documentElement.dataset.presentation = GARDEN_MODE ? 'garden' : 'classic';
const world = document.querySelector<HTMLElement>('#world')!;
const canvas = document.querySelector<HTMLCanvasElement>('#atmosphere')!;
const backdrop = GARDEN_MODE ? new ForestAtmosphere(canvas) : undefined;
export const game = new Phaser.Game(GAME_CONFIG);

if (backdrop) {
  game.events.on('atmosphere:frame', (motion: CameraMotion) => backdrop.update(motion));
  const sizeObserver = new ResizeObserver(() => {
    if (!game.scale?.gameSize) return;
    const width = gardenViewportWidth(world.clientWidth, world.clientHeight);
    if (width !== game.scale.gameSize.width) game.scale.setGameSize(width, VIEW_HEIGHT);
  });
  const fullscreen = (event: KeyboardEvent): void => {
    if (event.code !== 'KeyF' || event.repeat || event.metaKey || event.ctrlKey || event.altKey) return;
    if (document.fullscreenElement === world) void document.exitFullscreen().catch(() => undefined);
    else if (document.fullscreenEnabled) void world.requestFullscreen().catch(() => undefined);
  };
  game.events.once(Phaser.Core.Events.READY, () => sizeObserver.observe(world));
  document.addEventListener('keydown', fullscreen);
  game.events.once(Phaser.Core.Events.DESTROY, () => {
    sizeObserver.disconnect();
    document.removeEventListener('keydown', fullscreen);
    backdrop.destroy();
  });
}
