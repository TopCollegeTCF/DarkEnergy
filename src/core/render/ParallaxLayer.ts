import { Container, Rectangle, TilingSprite, type Texture } from 'pixi.js';
import type { Camera } from './Camera';
import { FogFilter, type FogOptions } from './filters/FogFilter';
import type { Renderer } from './Renderer';

export interface ParallaxOptions {
  factor: number;
  /** Слой, перед которым вставить параллакс (по умолчанию — рельеф). */
  before?: string;
  /** Туман слоя; null — без тумана (низкое качество или стилистика). */
  fog?: FogOptions | null;
}

interface Strip {
  sprite: TilingSprite;
  margin: number;
}

/**
 * Слой параллакса. Двигается камерой с коэффициентом factor; бесконечные
 * полосы — TilingSprite (одна текстура на GPU, без сотен Graphics),
 * атмосфера — FogFilter, шум которого привязан к прокрутке слоя.
 */
export class ParallaxLayer {
  readonly container: Container;
  readonly fog: FogFilter | null;
  private readonly strips: Strip[] = [];
  private readonly filterArea = new Rectangle();
  private readonly offResize: () => void;

  constructor(
    private readonly renderer: Renderer,
    readonly name: string,
    readonly options: ParallaxOptions,
  ) {
    this.fog = options.fog ? new FogFilter(options.fog) : null;
    this.container = renderer.layers.add(name, {
      space: 'world',
      factor: options.factor,
      update: (camera, time) => this.update(camera, time),
    }, options.before ?? 'terrain');
    if (this.fog) this.container.filters = [this.fog];
    this.offResize = renderer.onResize((width, height) => this.setScreen(width, height));
    this.setScreen(renderer.screenWidth, renderer.screenHeight);
  }

  /** Бесконечная полоса из текстуры с периодом texture.width. */
  addStrip(texture: Texture, y: number, alpha = 1): TilingSprite {
    const sprite = new TilingSprite({ texture, width: texture.width, height: texture.height });
    sprite.y = y;
    sprite.alpha = alpha;
    this.container.addChild(sprite);
    this.strips.push({ sprite, margin: texture.width });
    return sprite;
  }

  /** Область фильтра — весь canvas (глобальные координаты). */
  private setScreen(width: number, height: number): void {
    this.filterArea.width = width;
    this.filterArea.height = height;
    if (this.fog) this.container.filterArea = this.filterArea;
  }

  private update(camera: Camera, timeSeconds: number): void {
    const view = camera.worldView;
    const factor = this.options.factor;
    for (const { sprite, margin } of this.strips) {
      // Полоса всегда покрывает видимую область слоя; узор сдвигается tilePosition.
      const left = camera.scrollX * factor + (view.x - camera.scrollX) - margin;
      sprite.x = left;
      sprite.width = view.width + margin * 2;
      sprite.tilePosition.x = -left;
    }
    if (this.fog) {
      this.fog.time = timeSeconds;
      this.fog.setScroll((camera.scrollX * factor) / camera.viewWidth, (camera.scrollY * factor) / camera.viewHeight);
    }
  }

  destroy(): void {
    this.offResize();
    this.strips.length = 0;
    this.renderer.layers.remove(this.name);
    this.fog?.destroy();
  }
}
