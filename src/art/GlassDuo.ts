import type Phaser from 'phaser';
import reference from './glass-duo.png?inline';

export const GLASS_ART = 'uploaded-glass-duo';
export const GLASS_URL = reference;
export const SHELL_SIZE = 112;

type Kind = 'robot' | 'satellite';

const crop = {
  robot: { x: 65, y: 76, width: 868, height: 877 },
  satellite: { x: 1014, y: 291, width: 464, height: 464 },
} as const;

interface Skin { base: HTMLCanvasElement; mask: HTMLCanvasElement }
const skins = new WeakMap<Phaser.Textures.TextureManager, Partial<Record<Kind, Skin>>>();

function layer(): HTMLCanvasElement {
  const view = document.createElement('canvas');
  view.width = view.height = SHELL_SIZE;
  return view;
}

function twoD(view: HTMLCanvasElement): CanvasRenderingContext2D {
  const ctx = view.getContext('2d');
  if (!ctx) throw new Error('Glass renderer needs Canvas 2D.');
  return ctx;
}

function makeSkin(textures: Phaser.Textures.TextureManager, kind: Kind): Skin {
  const existing = skins.get(textures)?.[kind];
  if (existing) return existing;
  const source = textures.get(GLASS_ART).getSourceImage() as HTMLImageElement;
  const n = SHELL_SIZE;
  const sharp = layer();
  const sharpCtx = twoD(sharp);
  const a = crop[kind];
  sharpCtx.imageSmoothingQuality = 'high';
  sharpCtx.drawImage(source, a.x, a.y, a.width, a.height, 0, 0, n, n);

  const mask = layer();
  const m = twoD(mask);
  const r = n * 0.493;
  const centerX = n / 2;
  const centerY = n / 2;
  const gradient = m.createRadialGradient(centerX, centerY, 0, centerX, centerY, r);
  if (kind === 'robot') {
    gradient.addColorStop(0.54, '#ffffff00');
    gradient.addColorStop(0.65, '#ffffff00');
    gradient.addColorStop(0.73, '#ffffffa3');
    gradient.addColorStop(0.87, '#fffffff5');
    gradient.addColorStop(0.96, '#ffffffba');
  } else {
    gradient.addColorStop(0, '#ffffff40');
    gradient.addColorStop(0.59, '#ffffffa3');
    gradient.addColorStop(0.86, '#ffffffeb');
    gradient.addColorStop(0.96, '#ffffff90');
  }
  gradient.addColorStop(1, '#ffffff00');
  m.fillStyle = gradient;
  m.fillRect(0, 0, n, n);
  m.globalCompositeOperation = 'destination-in';
  m.drawImage(sharp, 0, 0);

  const frost = layer();
  const f = twoD(frost);
  f.filter = kind === 'robot' ? 'blur(2.5px)' : 'blur(1.7px)';
  f.drawImage(sharp, 0, 0);
  f.filter = 'none';
  f.globalCompositeOperation = 'destination-in';
  f.drawImage(mask, 0, 0);

  const base = layer();
  const ctx = twoD(base);
  ctx.drawImage(sharp, 0, 0);
  ctx.globalAlpha = 0.86;
  ctx.drawImage(frost, 0, 0);
  ctx.globalAlpha = 1;

  skins.set(textures, { ...skins.get(textures), [kind]: { base, mask } });
  return { base, mask };
}

export interface SampleRect { x: number; y: number; width: number; height: number }

export function clampSample(x: number, y: number, size: number, width: number, height: number): SampleRect {
  const span = Math.max(1, Math.min(size, width, height));
  return {
    x: Math.max(0, Math.min(width - span, x - span / 2)),
    y: Math.max(0, Math.min(height - span, y - span / 2)),
    width: span,
    height: span,
  };
}

let nextGlass = 0;

export class GlassSurface {
  readonly image: Phaser.GameObjects.Image;
  private readonly skin: Skin;
  private readonly surface: Phaser.Textures.CanvasTexture;
  private readonly layer: HTMLCanvasElement;
  private readonly light: CanvasRenderingContext2D;

  constructor(private readonly scene: Phaser.Scene, private readonly kind: Kind, depth: number) {
    this.skin = makeSkin(scene.textures, kind);
    this.surface = scene.textures.createCanvas('glass-dynamic-' + (++nextGlass), SHELL_SIZE, SHELL_SIZE)!;
    this.surface.context.drawImage(this.skin.base, 0, 0);
    this.surface.refresh();
    this.image = scene.add.image(0, 0, this.surface).setDepth(depth);
    this.layer = layer();
    this.light = twoD(this.layer);
  }

  place(x: number, y: number, size: number): void {
    this.image.setPosition(x, y).setDisplaySize(size, size);
  }

  render(atmosphere: HTMLCanvasElement, camera: Phaser.Cameras.Scene2D.Camera): void {
    if (!this.image.visible || atmosphere.dataset.ready !== 'true' || camera.zoom <= 0 ||
        atmosphere.width < 2 || atmosphere.height < 2) return;

    const n = SHELL_SIZE;
    const px = (this.image.x - camera.worldView.x) * camera.zoom;
    const py = (this.image.y - camera.worldView.y) * camera.zoom;
    const projected = this.image.displayWidth * camera.zoom;
    if (px < -projected || py < -projected || px > camera.width + projected || py > camera.height + projected) return;

    const scaleX = atmosphere.width / Math.max(1, camera.width);
    const scaleY = atmosphere.height / Math.max(1, camera.height);
    const x = px * scaleX;
    const y = py * scaleY;
    const footprint = projected * Math.max(scaleX, scaleY);
    const transmission = clampSample(x - footprint * 0.24, y, footprint * 2.65, atmosphere.width, atmosphere.height);
    const reflection = clampSample(x + footprint * 0.9, y - footprint * 0.65, footprint * 3.8, atmosphere.width, atmosphere.height);
    const l = this.light;
    l.clearRect(0, 0, n, n);
    l.save();
    l.filter = this.kind === 'robot' ? 'blur(5.5px)' : 'blur(4.5px)';
    l.globalAlpha = this.kind === 'robot' ? 0.25 : 0.16;
    l.drawImage(atmosphere, transmission.x, transmission.y, transmission.width, transmission.height, -11, -11, n + 22, n + 22);
    l.translate(n, 0);
    l.scale(-1, 1);
    l.filter = 'blur(3px)';
    l.globalAlpha = this.kind === 'robot' ? 0.23 : 0.25;
    l.globalCompositeOperation = 'screen';
    l.drawImage(atmosphere, reflection.x, reflection.y, reflection.width, reflection.height, -8, -8, n + 16, n + 16);
    l.restore();
    l.save();
    l.globalCompositeOperation = 'destination-in';
    l.drawImage(this.skin.mask, 0, 0);
    l.restore();

    const ctx = this.surface.context;
    ctx.clearRect(0, 0, n, n);
    ctx.drawImage(this.skin.base, 0, 0);
    ctx.drawImage(this.layer, 0, 0);
    this.surface.refresh();
  }

  destroy(): void {
    if (this.image.scene) this.image.destroy();
    if (this.scene.textures.exists(this.surface.key)) this.scene.textures.remove(this.surface.key);
  }
}
