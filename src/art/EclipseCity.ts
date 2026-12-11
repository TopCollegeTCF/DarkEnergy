import type Phaser from 'phaser';
import layout from './eclipse/layout.json';
import type { Level } from '../levels/schema';

const files = import.meta.glob<string>('./eclipse/*.webp', {
  eager: true, import: 'default', query: '?inline',
});
const asset = (name: string): string => files['./eclipse/' + name + '.webp'];
const art = ['sky', ...layout.bands.map(b => b.name), 'gear', 'cloud'];
const span = [720, 1050, 1570, 2210, 2790];
const panX = (view: number, travel: number, layer: number, width: number): number =>
  (width >= view ? Math.max(0, Math.min(width - view, 500 - view / 2 + span[layer] * travel))
    : -(view - width) / 2);

export class EclipseCity {
  private sprites = new Map<string, HTMLImageElement>();
  private pending?: Promise<void>;
  private disposed = false;

  warm(): Promise<void> {
    return this.pending ??= Promise.all(art.map(async key => {
      const img = new Image();
      img.src = asset(key);
      await img.decode();
      return [key, img] as const;
    })).then(all => {
      if (!this.disposed) this.sprites = new Map(all);
    }).catch(() => undefined);
  }

  paint(ctx: CanvasRenderingContext2D, width: number, height: number, dpr: number,
    travel: number, altitude: number, time: number): boolean {
    const sky = this.sprites.get('sky');
    if (!sky) return false;
    const h = 540;
    const scale = height / h;
    const v = width / scale;
    ctx.setTransform(scale * dpr, 0, 0, scale * dpr, 0, 0);
    ctx.globalAlpha = 1;
    const k = Math.max(v / sky.naturalWidth, h / sky.naturalHeight) * 1.075;
    const sw = sky.naturalWidth * k;
    const sh = sky.naturalHeight * k;
    const drift = Math.min(1, Math.max(0, .66 + (travel - .5) * .22));
    ctx.drawImage(sky, (v - sw) * drift, (h - sh) * .38, sw, sh);

    const cloud = this.sprites.get('cloud')!;
    ctx.globalAlpha = .23;
    const slide = 470 * travel;
    ctx.drawImage(cloud, v * .16 - slide + Math.sin(time * .11) * 27, 215, 480, 158);
    ctx.drawImage(cloud, v * .74 - slide * .24 + Math.sin(time * .09 + 2.4) * 24, 288, 415, 139);
    ctx.globalAlpha = 1;

    const haze = ctx.createLinearGradient(0, 246, 0, h);
    haze.addColorStop(0, 'rgba(107,75,134,0)');
    haze.addColorStop(.63, 'rgba(134,93,166,.18)');
    haze.addColorStop(1, 'rgba(111,77,145,.24)');
    ctx.fillStyle = haze;
    ctx.fillRect(0, 245, v, h - 245);

    for (const [i, layer] of layout.bands.entries()) {
      const img = this.sprites.get(layer.name)!;
      const left = panX(v, travel, i, layer.width);
      const sourceStart = Math.max(0, left);
      const right = Math.min(layer.width, left + v);
      const ratio = img.naturalWidth / layer.width;
      const y = layer.top + (altitude - .5) * i * 6;
      // Crop to the part inside the camera; this avoids scaling a full 6k strip every frame.
      ctx.drawImage(img, sourceStart * ratio, 0, (right - sourceStart) * ratio, img.naturalHeight,
        sourceStart - left, y, right - sourceStart, layer.height);
      if (i === 3) this.rotors(ctx, v, travel, time);
    }
    const shade = ctx.createLinearGradient(0, 420, 0, h);
    shade.addColorStop(0, 'rgba(13,9,24,0)');
    shade.addColorStop(1, 'rgba(11,7,18,.66)');
    ctx.fillStyle = shade;
    ctx.fillRect(0, 420, v, h - 420);
    return true;
  }

  private rotors(ctx: CanvasRenderingContext2D, view: number, travel: number, t: number): void {
    const gear = this.sprites.get('gear')!;
    const left = panX(view, travel, 4, layout.bands[4].width);
    for (const [x, y, size, phase, speed] of [
      [685, 441, 240, 0.25, .16],
      [1675, 463, 256, 1.1, -.21],
      [2650, 386, 215, 0.55, .19],
      [3410, 472, 283, 0.9, -.18],
    ]) {
      const px = x - left;
      if (px + size < 0 || px - size > view) continue;
      ctx.save();
      ctx.translate(px, y);
      ctx.rotate(phase + t * speed);
      // The supplied modular gear is the only rotor. The ground cover is a different strip.
      ctx.drawImage(gear, -size / 2, -size * 634 / 1254, size, size);
      ctx.restore();
    }
  }

  destroy(): void {
    this.disposed = true;
    this.sprites.clear();
  }
}

const nPanel = 9;
const panelKey = (i: number) => 'eclipse-panel-' + i;
export function preloadEclipsePanels(scene: Phaser.Scene): void {
  for (let i = 1; i <= nPanel; i++) scene.load.image(panelKey(i), asset('panel-' + i));
  scene.load.image('eclipse-foundation', asset('foundation'));
}

export function paintEclipsePanels(scene: Phaser.Scene, platforms: Level['platforms']): void {
  const block = scene.add.graphics().setDepth(-4);
  const edge = scene.add.graphics().setDepth(-2);
  for (const [i, p] of platforms.entries()) {
    const x = p.x - p.width / 2;
    const y = p.y - p.height / 2;
    const w = p.width;
    const h = p.height;
    block.fillStyle(0x251e30, 1).fillRect(x, y, w, h);
    if (i === 0) {
      // The foundation texture fades underneath the real ledge, while the top
      // remains continuous and unambiguous during play.
      for (let left = x; left < x + w; left += 245) {
        const run = Math.min(245, x + w - left);
        scene.add.image(left + run / 2, y + h / 2 + 2, 'eclipse-foundation')
          .setDepth(-3).setDisplaySize(run, h - 4).setFlipX(Math.round((left-x) / 245) % 2 === 1).setAlpha(.68);
      }
    } else if (i <= nPanel) {
      scene.add.image(p.x, p.y, panelKey(i)).setDepth(-3)
        .setDisplaySize(w - 2, h - 4).setAlpha(.90);
    }
    edge.fillStyle(0x241d2d, .78).fillRect(x, y + 1, w, 4);
    edge.lineStyle(1.3, 0x9b7cb2, .70).lineBetween(x, y + 1, x + w, y + 1);
    edge.lineStyle(1, 0x8e6e9a, .37).lineBetween(x, y + h - 1, x + w, y + h - 1);
  }
}
