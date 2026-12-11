import { Application, Container, Rectangle, type Texture } from 'pixi.js';
import { Camera, type Point } from './Camera';
import { PostFxFilter, type PostFxOptions } from './filters/PostFxFilter';
import { Layers } from './Layers';
import { QUALITY_PROFILES, type QualityProfile } from './Quality';

/**
 * letterbox — фиксированный логический вид (960×540), canvas вписан и
 * отцентрован; fill-height — высота логического вида фиксирована, ширина
 * растёт по экрану (атмосферный режим садов).
 */
export type FitMode = 'letterbox' | 'fill-height';

export interface RendererOptions {
  host: HTMLElement;
  viewWidth: number;
  viewHeight: number;
  fit: FitMode;
  transparent: boolean;
  background: number;
  quality: QualityProfile;
}

type ResizeListener = (screenWidth: number, screenHeight: number) => void;

/**
 * Рендер на PixiJS v8 (WebGL2). Свой игровой цикл: Pixi ticker выключен,
 * кадр рисует GameLoop через render(). Логические координаты вида
 * отображаются в CSS-пиксели canvas масштабом viewScale.
 */
export class Renderer {
  readonly camera: Camera;
  readonly layers: Layers;
  /** Всё, что под пост-обработкой. */
  readonly sceneRoot = new Container();
  /** HUD и отладка поверх пост-обработки. */
  readonly overlayRoot = new Container();
  viewWidth: number;
  readonly viewHeight: number;
  viewScale = 1;
  screenWidth = 1;
  screenHeight = 1;
  quality: QualityProfile;
  private postFx: PostFxFilter | null = null;
  private postFxOptions: PostFxOptions | null = null;
  private readonly screenArea = new Rectangle();
  private readonly listeners = new Set<ResizeListener>();
  private readonly observer: ResizeObserver;
  private readonly scratch: Point = { x: 0, y: 0 };

  private constructor(
    readonly app: Application,
    private readonly options: RendererOptions,
  ) {
    this.quality = options.quality;
    this.viewWidth = options.viewWidth;
    this.viewHeight = options.viewHeight;
    this.camera = new Camera(options.viewWidth, options.viewHeight);
    app.stage.addChild(this.sceneRoot, this.overlayRoot);
    this.layers = new Layers(this.sceneRoot, this.overlayRoot);
    this.observer = new ResizeObserver(() => this.resize());
    this.observer.observe(options.host);
    this.resize();
  }

  static async create(options: RendererOptions): Promise<Renderer> {
    const app = new Application();
    await app.init({
      preference: 'webgl',
      autoStart: false,
      sharedTicker: false,
      antialias: options.quality.antialias,
      backgroundAlpha: options.transparent ? 0 : 1,
      background: options.background,
      resolution: Renderer.resolutionFor(options.quality),
      autoDensity: true,
      width: Math.max(1, options.host.clientWidth),
      height: Math.max(1, options.host.clientHeight),
      powerPreference: 'high-performance',
    });
    app.ticker?.stop();
    const canvas = app.canvas;
    canvas.style.position = 'absolute';
    canvas.style.display = 'block';
    canvas.style.touchAction = 'none';
    options.host.appendChild(canvas);
    return new Renderer(app, options);
  }

  private static resolutionFor(quality: QualityProfile): number {
    return Math.min(globalThis.devicePixelRatio || 1, quality.maxResolution);
  }

  /** Прямоугольник всего canvas в глобальных координатах — filterArea для экранных фильтров. */
  get screenRect(): Rectangle {
    return this.screenArea;
  }

  get canvas(): HTMLCanvasElement {
    return this.app.canvas;
  }

  setBackground(color: number, alpha = 1): void {
    this.app.renderer.background.color = color;
    this.app.renderer.background.alpha = alpha;
  }

  /** Включить пост-обработку, если её разрешает профиль качества. */
  enablePostFx(options: PostFxOptions = {}): PostFxFilter | null {
    this.postFxOptions = options;
    this.disablePostFxFilter();
    if (!this.quality.postFx) return null;
    this.postFx = new PostFxFilter(options);
    this.sceneRoot.filters = [this.postFx];
    this.sceneRoot.filterArea = this.screenArea;
    return this.postFx;
  }

  disablePostFx(): void {
    this.postFxOptions = null;
    this.disablePostFxFilter();
  }

  /** Сменить профиль качества на лету (адаптивное понижение). */
  setQuality(quality: QualityProfile): void {
    this.quality = quality;
    this.app.renderer.resolution = Renderer.resolutionFor(quality);
    if (this.postFxOptions) this.enablePostFx(this.postFxOptions);
    this.resize();
  }

  lowerQualityTo(level: QualityProfile['level']): void {
    this.setQuality(QUALITY_PROFILES[level]);
  }

  onResize(listener: ResizeListener): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  /** Мир → CSS-пиксели относительно левого верхнего угла canvas. */
  worldToClient(x: number, y: number, factor = 1, out: Point = { x: 0, y: 0 }): Point {
    const p = this.camera.worldToScreen(x, y, factor, this.scratch);
    out.x = p.x * this.viewScale;
    out.y = p.y * this.viewScale;
    return out;
  }

  /** Растеризовать Graphics/Container в текстуру (силуэтные спрайты, тайлы). */
  generateTexture(target: Container, width: number, height: number, resolution?: number): Texture {
    return this.app.renderer.generateTexture({
      target,
      frame: new Rectangle(0, 0, width, height),
      resolution: resolution ?? this.app.renderer.resolution,
      antialias: true,
    });
  }

  render(timeSeconds: number): void {
    this.layers.apply(this.camera, timeSeconds);
    if (this.postFx) {
      this.postFx.time = timeSeconds;
    }
    this.app.render();
  }

  destroy(): void {
    this.observer.disconnect();
    this.listeners.clear();
    this.disablePostFxFilter();
    this.app.destroy({ removeView: true }, { children: true, texture: true, textureSource: true });
  }

  private disablePostFxFilter(): void {
    if (!this.postFx) return;
    this.sceneRoot.filters = [];
    this.postFx.destroy();
    this.postFx = null;
  }

  private resize(): void {
    const host = this.options.host;
    const hostWidth = Math.max(1, host.clientWidth);
    const hostHeight = Math.max(1, host.clientHeight);

    if (this.options.fit === 'fill-height') {
      this.viewWidth = Math.max(1, Math.round((hostWidth * this.viewHeight) / hostHeight));
      this.viewScale = hostHeight / this.viewHeight;
    } else {
      this.viewWidth = this.options.viewWidth;
      this.viewScale = Math.min(hostWidth / this.viewWidth, hostHeight / this.viewHeight);
    }

    this.screenWidth = Math.max(1, Math.round(this.viewWidth * this.viewScale));
    this.screenHeight = Math.max(1, Math.round(this.viewHeight * this.viewScale));
    const style = this.canvas.style;
    style.left = `${Math.round((hostWidth - this.screenWidth) / 2)}px`;
    style.top = `${Math.round((hostHeight - this.screenHeight) / 2)}px`;
    this.app.renderer.resize(this.screenWidth, this.screenHeight, Renderer.resolutionFor(this.quality));

    for (const root of [this.sceneRoot, this.overlayRoot]) root.scale.set(this.viewScale);
    this.screenArea.width = this.screenWidth;
    this.screenArea.height = this.screenHeight;
    this.camera.setView(this.viewWidth, this.viewHeight);
    this.listeners.forEach((listener) => listener(this.screenWidth, this.screenHeight));
  }
}
