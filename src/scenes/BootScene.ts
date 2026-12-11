import { GARDEN_MODE } from '../art/gardenMode';
import { GLASS_ART, GLASS_URL } from '../art/GlassDuo';
import { loadTigribDecoration } from '../art/TigribDecoration';
import { loadEclipseScenery } from '../art/EclipseScenery';
import { createTextures } from '../art/textures';
import { loadAnimations } from '../game/animations/animations';
import type { Scene, SceneContext } from '../core/scene/Scene';

async function loadImage(url: string): Promise<HTMLImageElement> {
  const image = new Image();
  image.src = url;
  await image.decode();
  return image;
}

/** Загрузка ресурсов и запуск игровых сцен. */
export class BootScene implements Scene {
  constructor(private readonly onReady?: () => void) {}

  create(ctx: SceneContext): void {
    const { engine } = ctx;
    createTextures(engine);
    const ready = GARDEN_MODE
      ? loadImage(GLASS_URL).then((image) => { engine.images.set(GLASS_ART, image); })
      : Promise.resolve();

    void Promise.all([ready, loadAnimations(engine), loadTigribDecoration(engine), GARDEN_MODE ? loadEclipseScenery(engine) : undefined]).then(() => {
      // HUD подписывается на hud:update раньше, чем Game отправит первое состояние.
      if (this.onReady) this.onReady();
      else {
        if (!GARDEN_MODE) ctx.scenes.start('HUD');
        ctx.scenes.start('Game');
      }
      ctx.scenes.stop('Boot');
    }, (error: unknown) => {
      console.error('[boot] не удалось загрузить ресурсы', error);
    });
  }
}
