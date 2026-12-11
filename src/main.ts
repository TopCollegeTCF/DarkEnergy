import './game/garden.css';
import { ForestAtmosphere } from './game/animations/ForestAtmosphere';
import { GARDEN_MODE } from './game/animations/gardenMode';
import { Engine } from './backend/engine/core/Engine';
import { engineOptions } from './app/config';
import { BootScene } from './frontend/ui/scenes/BootScene';
import { GameScene } from './backend/engine/scenes/GameScene';
import { HUDScene } from './frontend/ui/scenes/HUDScene';
import { LEVEL_IDS } from './game/levels/loader';
import { editorPreviewLevel } from './game/levels/editorPreview';
import type { Level } from './game/levels/schema';
import { mountShell } from './frontend/ui/Shell';

// Keep Pixi's lazy renderer modules initialized before asking for a renderer.
async function boot() {
  document.documentElement.dataset.presentation = GARDEN_MODE ? 'garden' : 'classic';
  const world = document.querySelector<HTMLElement>('#world')!;
  const host = document.querySelector<HTMLElement>('#game')!;
  const canvas = document.querySelector<HTMLCanvasElement>('#atmosphere')!;
  const params = new URLSearchParams(location.search);
  let draft: Level | undefined;
  if (params.get('editor-preview') === '1') {
    try { draft = editorPreviewLevel(location.hash); }
    catch (error) {
      const ending = document.querySelector<HTMLElement>('#ending')!;
      ending.dataset.visible = 'true';
      ending.textContent = error instanceof Error ? error.message : 'Черновик не удалось прочитать.';
      return;
    }
  }
  const backdrop = GARDEN_MODE ? new ForestAtmosphere(canvas) : undefined;

  const engine = await Engine.create(engineOptions(host));

  const requested = params.get('level');
  const editorPreview = Boolean(draft) || (requested !== null && LEVEL_IDS.includes(requested));
  let selectedLevel: string | undefined;
  let unmountShell: (() => void) | undefined;

  function showMenu() {
    unmountShell = mountShell(engine.events, (id) => {
      selectedLevel = id;
      if (!GARDEN_MODE) engine.scenes.start('HUD');
      engine.scenes.start('Game');
    }, () => {
      engine.scenes.stop('Game');
      engine.scenes.stop('HUD');
    });
  }

  engine.scenes
    .register('Boot', () => new BootScene(editorPreview ? undefined : showMenu))
    .register('Game', () => new GameScene(selectedLevel, draft))
    .register('HUD', () => new HUDScene());

  if (backdrop) {
    engine.events.on('atmosphere:frame', (motion) => backdrop.update(motion));
    engine.events.on('game:pause', () => backdrop.setPaused(true));
    engine.events.on('game:resume', () => backdrop.setPaused(false));
  }

  // Колбэк вызывается прямо из keydown: жест пользователя ещё активен.
  engine.input.onPress('fullscreen', () => {
    if (document.fullscreenElement === world) void document.exitFullscreen().catch(() => undefined);
    else if (document.fullscreenEnabled) void world.requestFullscreen().catch(() => undefined);
  });

  engine.scenes.start('Boot');
  engine.start();
  if (editorPreview) host.focus();

  if (import.meta.hot) {
    import.meta.hot.dispose(() => {
      unmountShell?.();
      engine.destroy();
      backdrop?.destroy();
    });
  }
}

void boot().catch((error: unknown) => {
  console.error('[darkenergy] запуск не удался', error);
  const ending = document.querySelector<HTMLElement>('#ending');
  if (ending) {
    ending.dataset.visible = 'true';
    ending.textContent = 'Не удалось запустить игру. Проверь, что WebGL включён в браузере.';
  }
});
