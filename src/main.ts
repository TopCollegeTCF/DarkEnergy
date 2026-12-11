import './game/garden.css';
import { ForestAtmosphere } from './game/animations/ForestAtmosphere';
import { GARDEN_MODE } from './game/animations/gardenMode';
import { Engine } from './backend/engine/core/Engine';
import { engineOptions } from './app/config';
import { BootScene } from './frontend/ui/scenes/BootScene';
import { GameScene } from './backend/engine/scenes/GameScene';
import { HUDScene } from './frontend/ui/scenes/HUDScene';

document.documentElement.dataset.presentation = GARDEN_MODE ? 'garden' : 'classic';
const world = document.querySelector<HTMLElement>('#world')!;
const host = document.querySelector<HTMLElement>('#game')!;
const canvas = document.querySelector<HTMLCanvasElement>('#atmosphere')!;
const backdrop = GARDEN_MODE ? new ForestAtmosphere(canvas) : undefined;

// Finish evaluating the single-file bundle before Pixi loads its environment.
async function startGame(): Promise<void> {
  const engine = await Engine.create(engineOptions(host));

  engine.scenes
    .register('Boot', () => new BootScene())
    .register('Game', () => new GameScene())
    .register('HUD', () => new HUDScene());

  if (backdrop) engine.events.on('atmosphere:frame', (motion) => backdrop.update(motion));

  // Колбэк вызывается прямо из keydown: жест пользователя ещё активен.
  engine.input.onPress('fullscreen', () => {
    if (document.fullscreenElement === world) void document.exitFullscreen().catch(() => undefined);
    else if (document.fullscreenEnabled) void world.requestFullscreen().catch(() => undefined);
  });

  engine.scenes.start('Boot');
  engine.start();
  host.focus();

  if (import.meta.hot) {
    import.meta.hot.dispose(() => {
      engine.destroy();
      backdrop?.destroy();
    });
  }
}
void startGame().catch((error: unknown) => console.error('[boot] не удалось запустить игру', error));
