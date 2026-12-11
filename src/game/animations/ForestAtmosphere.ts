import { blackSilhouette } from './blackSilhouette';
import { EclipseRouteBackdrop } from './EclipseRouteBackdrop';
import manifest from './forest/layers.json';

interface Plane {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
  depth: number;
  pivot?: number[];
  wind?: number;
  rock?: number;
  phase?: number;
}

const png = import.meta.glob<string>('./forest/*.png', {
  eager: true,
  import: 'default',
  query: '?inline',
});
const FOREGROUND_DEPTH = 51;
const HERO_LAYERS = new Set(['field', 'robot', 'pearl']);
const planes: Plane[] = manifest.layers.filter((layer) => !HERO_LAYERS.has(layer.id));
const CW = manifest.width;
const CH = manifest.height;

export function forestImage(id: string): string {
  const url = png['./forest/' + id + '.png'];
  if (!url) throw new Error('Missing layer: ' + id);
  return url;
}

export function depthOffset(depth: number, travel: number): number {
  return -(Math.max(0, Math.min(1, travel)) * 2 - 1) * depth * 1.27;
}

export interface CameraMotion {
  travel: number; height: number; frozen: boolean; levelId?: string; worldX?: number;
}

export class ForestAtmosphere {
  private readonly images = new Map<string, HTMLImageElement>();
  private readonly silhouettes = new Map<string, HTMLCanvasElement>();
  private readonly motionQuery = matchMedia('(prefers-reduced-motion: reduce)');
  private readonly ctx: CanvasRenderingContext2D;
  private readonly routeBackdrop = new EclipseRouteBackdrop();
  private pan = 0;
  private worldX = 0;
  private paused = false;
  private lift = 0.5;
  private target: CameraMotion = { travel: 0, height: 0.5, frozen: false };
  private time = 0;
  private prev = 0;
  private token = 0;
  private width = 0;
  private height = 0;
  private dpr = 1;
  private disposed = false;

  constructor(private readonly canvas: HTMLCanvasElement) {
    const ctx = canvas.getContext('2d', { alpha: false });
    if (!ctx) throw new Error('Canvas 2D is not available.');
    this.ctx = ctx;
    this.resize();
    window.addEventListener('resize', this.resize);
    void this.routeBackdrop.load();
    void this.load();
  }

  update(motion: CameraMotion): void {
    // A restart resets the camera instead of showing the end of the last attempt.
    if (motion.levelId !== this.target.levelId || (motion.worldX ?? 0) + 360 < this.worldX) this.worldX = motion.worldX ?? 0;
    this.target = motion;
  }

  setPaused(paused: boolean): void {
    this.paused = paused;
    this.prev = 0;
  }

  private readonly resize = (): void => {
    this.dpr = Math.min(1.4, window.devicePixelRatio || 1);
    this.width = Math.max(1, this.canvas.clientWidth);
    this.height = Math.max(1, this.canvas.clientHeight);
    this.canvas.width = Math.round(this.width * this.dpr);
    this.canvas.height = Math.round(this.height * this.dpr);
    if (this.paused && this.canvas.dataset.ready === 'true') this.paint(this.motionQuery.matches ? 0 : this.time);
  };

  private async load(): Promise<void> {
    await Promise.all(planes.map(async (layer) => {
      const img = new Image();
      img.src = forestImage(layer.id);
      try {
        await img.decode();
        if (this.disposed) return;
        this.images.set(layer.id, img);
        if (layer.depth >= FOREGROUND_DEPTH && layer.id !== 'nearLight') {
          this.silhouettes.set(layer.id, blackSilhouette(img));
        }
      } catch {
        // A missing plane must not prevent the rest of the scene from rendering.
      }
    }));
    if (this.disposed) return;
    this.canvas.dataset.layers = String(this.images.size);
    this.paint(0);
    this.canvas.dataset.ready = 'true';
    this.token = requestAnimationFrame(this.tick);
  }

  private readonly tick = (now: number): void => {
    if (this.paused) {
      this.token = requestAnimationFrame(this.tick);
      return;
    }
    const dt = this.prev ? Math.min((now - this.prev) / 1000, 0.045) : 0;
    this.prev = now;
    if (!this.target.frozen) this.time += dt;
    const ease = 1 - Math.exp(-dt * 4.5);
    this.pan += (this.target.travel - this.pan) * ease;
    this.worldX += ((this.target.worldX ?? 0) - this.worldX) * (1 - Math.exp(-dt * 14));
    this.lift += (this.target.height - this.lift) * ease;
    this.paint(this.motionQuery.matches ? 0 : this.time);
    this.token = requestAnimationFrame(this.tick);
  };

  private paint(t: number): void {
    const { ctx, width, height, dpr } = this;
    if (this.target.levelId === 'level-01'
      && this.routeBackdrop.paint(ctx, this.canvas.width, this.canvas.height, this.worldX, t)) {
      this.canvas.dataset.backdrop = 'eclipse-city-v3';
      return;
    }
    delete this.canvas.dataset.backdrop;
    const ratio = width / height;
    const scale = Math.max(width / CW, height / CH) * 1.13;
    const anchorX = ratio < 1 ? 0.59 : 0.5;
    const originX = width * anchorX - CW * scale * anchorX;
    const originY = (height - CH * scale) * 0.52;
    ctx.resetTransform();
    ctx.fillStyle = '#0c0920';
    ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);
    ctx.setTransform(scale * dpr, 0, 0, scale * dpr, originX * dpr, originY * dpr);
    const a = t * Math.PI * 2 / 9;
    const playingLevel = Boolean(this.target.levelId);
    for (const plane of planes) {
      // The former foreground glints would paint color over the silhouette.
      if (playingLevel && plane.id === 'nearLight') continue;
      const img = playingLevel && plane.depth >= FOREGROUND_DEPTH
        ? this.silhouettes.get(plane.id)
        : this.images.get(plane.id);
      if (!img) continue;
      const { id, depth, pivot } = plane;
      let x = plane.x + depthOffset(depth, this.pan);
      let y = plane.y + (this.lift - 0.5) * depth * 0.18;
      let alpha = 1;
      if (id === 'clouds') { x += Math.sin(a * 0.65) * 17; y += Math.sin(a * 0.49) * 2; }
      if (id === 'fog' || id === 'lowFog') { x += Math.sin(a * 0.7 + depth) * 19; y += Math.cos(a * 0.5) * 4; alpha = 0.84 + Math.sin(a * 0.53 + depth) * 0.12; }
      if (id === 'falls') { y += Math.sin(a * 3.2) * 1.2; alpha = 0.83 + Math.sin(a * 1.7) * 0.13; }
      if (id === 'train') { x += Math.sin(a * 0.64) * 151; y += (x - plane.x) * 0.031; }
      if (id === 'corona' || id === 'signal') alpha = 0.74 + Math.sin(a * 1.6 + depth) * 0.22;
      if (id === 'nearLight' || id === 'farLight') {
        x += Math.sin(a * 0.84 + depth) * 11;
        y += Math.sin(a * 1.14) * 6;
        alpha = 0.61 + Math.sin(a + depth) * 0.23;
      }

      ctx.save();
      ctx.globalAlpha = alpha;
      if (pivot) {
        const px = (pivot[0] ?? plane.x) - plane.x;
        const py = (pivot[1] ?? plane.y) - plane.y;
        ctx.translate(x + px, y + py);
        const angle = plane.rock ? t * Math.sign(plane.rock) * 0.13 :
          Math.sin(a * 1.42 + (plane.phase ?? 0)) * (plane.wind ?? 0) * 0.014;
        ctx.rotate(angle);
        ctx.drawImage(img, -px, -py);
      } else {
        ctx.drawImage(img, x, y);
      }
      ctx.restore();
    }
  }

  destroy(): void {
    this.disposed = true;
    cancelAnimationFrame(this.token);
    window.removeEventListener('resize', this.resize);
  }
}
