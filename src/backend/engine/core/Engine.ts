import type { Texture } from 'pixi.js';
import { GameEventBus } from './Events';
import { GameLoop } from './GameLoop';
import { Input, type InputBindings } from './input/Input';
import { PerformanceMonitor } from './PerformanceMonitor';
import { initPhysics } from './physics/PhysicsWorld';
import { AdaptiveQuality, lowerQuality, type QualityProfile } from './render/Quality';
import { Renderer, type FitMode } from './render/Renderer';
import { DEFAULT_SEED, Rng } from './Rng';
import { SceneManager } from './scene/SceneManager';

export interface EngineOptions {
  host: HTMLElement;
  view: { width: number; height: number; fit: FitMode };
  transparent: boolean;
  background: number;
  quality: QualityProfile;
  bindings: InputBindings<string>;
  seed?: number;
  /** Снижать качество при стабильно долгом кадре. */
  adaptiveQuality?: boolean;
}

/**
 * Точка сборки движка: рендер (PixiJS v8), физика (Rapier2D WASM),
 * фиксированный цикл, ввод, события, сцены, ресурсы. Игра получает
 * Engine через SceneContext и ничего не знает о Pixi Application или RAPIER.init.
 */
export class Engine {
  readonly events = new GameEventBus();
  readonly perf = new PerformanceMonitor();
  readonly scenes: SceneManager;
  readonly loop: GameLoop;
  /** Действия ввода (см. input/actions.ts); геймплей сужает тип до своих действий. */
  readonly input: Input<string>;
  readonly rng: Rng;
  readonly textures = new Map<string, Texture>();
  readonly images = new Map<string, HTMLImageElement>();
  private readonly adaptive: AdaptiveQuality | null;

  private constructor(
    readonly renderer: Renderer,
    private readonly options: EngineOptions,
  ) {
    this.rng = new Rng(options.seed ?? DEFAULT_SEED);
    this.input = new Input(options.bindings);
    this.input.attach(options.host);
    this.scenes = new SceneManager(this);
    this.adaptive = options.adaptiveQuality ? new AdaptiveQuality() : null;
    this.loop = new GameLoop({
      beginStep: () => this.input.beginStep(),
      fixedUpdate: (stepMs, step) => this.scenes.fixedUpdate(stepMs, step),
      endStep: () => this.input.endStep(),
      update: (deltaMs, alpha) => {
        this.scenes.update(deltaMs, alpha);
        this.renderer.camera.update(deltaMs);
      },
      render: (time) => this.renderer.render(time),
      sample: (physicsMs, renderMs, frameMs, steps) => {
        this.perf.sample(physicsMs, renderMs, frameMs, steps);
        if (this.adaptive?.sample(frameMs)) this.degradeQuality();
      },
    });
    this.events.on('game:pause', () => {
      this.input.setEnabled(false);
      this.loop.setPaused(true);
    });
    this.events.on('game:resume', () => {
      this.input.setEnabled(true);
      this.loop.setPaused(false);
    });
  }

  static async create(options: EngineOptions): Promise<Engine> {
    const [renderer] = await Promise.all([
      Renderer.create({
        host: options.host,
        viewWidth: options.view.width,
        viewHeight: options.view.height,
        fit: options.view.fit,
        transparent: options.transparent,
        background: options.background,
        quality: options.quality,
      }),
      initPhysics(),
    ]);
    return new Engine(renderer, options);
  }

  texture(key: string): Texture {
    const texture = this.textures.get(key);
    if (!texture) throw new Error(`Texture is not loaded: ${key}`);
    return texture;
  }

  image(key: string): HTMLImageElement {
    const image = this.images.get(key);
    if (!image) throw new Error(`Image is not loaded: ${key}`);
    return image;
  }

  start(): void {
    this.loop.start();
  }

  destroy(): void {
    this.loop.stop();
    this.scenes.destroy();
    this.input.destroy();
    this.events.destroy();
    this.textures.forEach((texture) => texture.destroy(true));
    this.textures.clear();
    this.renderer.destroy();
  }

  private degradeQuality(): void {
    const next = lowerQuality(this.renderer.quality.level);
    if (!next) return;
    this.renderer.lowerQualityTo(next);
    console.info(`[engine] quality → ${next} (кадр ${this.perf.lastFrameMs.toFixed(1)} ms)`);
  }

  get adaptiveQualityEnabled(): boolean {
    return Boolean(this.options.adaptiveQuality);
  }
}
