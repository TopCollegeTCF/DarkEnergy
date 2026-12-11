import layout from './eclipse/layout.json';

const files = import.meta.glob<string>('./eclipse/*.webp', {
  eager: true, import: 'default', query: '?inline',
});
const asset = (name: string): string => files['./eclipse/' + name + '.webp'];
const art = ['sky', ...layout.bands.map(b => b.name), 'gear', 'cloud'];
const span = [720, 1050, 1570, 2210, 2790];

function drawAtWidth(ctx: CanvasRenderingContext2D, image: HTMLImageElement,
  x: number, y: number, width: number): void {
  ctx.drawImage(image, x, y, width, width * image.naturalHeight / image.naturalWidth);
}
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

  paint(ctx: CanvasRenderingContext2D, width: number, height: number,
    travel: number, altitude: number, time: number): boolean {
    const sky = this.sprites.get('sky');
    if (!sky) return false;
    const h = 540;
    const scale = height / h;
    const v = width / scale;
    const sx = ctx.canvas.width / width * scale;
    const sy = ctx.canvas.height / height * scale;
    ctx.setTransform(sx, 0, 0, sy, 0, 0);
    ctx.globalAlpha = 1;
    const k = Math.max(v / sky.naturalWidth, h / sky.naturalHeight) * 1.075;
    const sw = sky.naturalWidth * k;
    const sh = sky.naturalHeight * k;
    const drift = Math.min(1, Math.max(0, .66 + (travel - .5) * .22));
    drawAtWidth(ctx, sky, (v - sw) * drift, (h - sh) * .38, sw);

    const cloud = this.sprites.get('cloud')!;
    ctx.globalAlpha = .23;
    const slide = 470 * travel;
    drawAtWidth(ctx, cloud, v * .16 - slide + Math.sin(time * .11) * 27, 215, 480);
    drawAtWidth(ctx, cloud, v * .74 - slide * .24 + Math.sin(time * .09 + 2.4) * 24, 288, 415);
    ctx.globalAlpha = 1;

    const haze = ctx.createLinearGradient(0, 246, 0, h);
    haze.addColorStop(0, 'rgba(107,75,134,0)');
    haze.addColorStop(.63, 'rgba(134,93,166,.18)');
    haze.addColorStop(1, 'rgba(111,77,145,.24)');
    ctx.fillStyle = haze;
    ctx.fillRect(0, 245, v, h - 245);

    // On a tall screen, pull the decorative camera back uniformly and keep
    // rooftops and shadows anchored to the bottom. The game camera is unchanged.
    const sceneryScale = .72 + .28 * Math.min(1, v / 960);
    const sceneryView = v / sceneryScale;
    ctx.setTransform(sx * sceneryScale, 0, 0, sy * sceneryScale,
      0, sy * h * (1 - sceneryScale));
    for (const [i, layer] of layout.bands.entries()) {
      const img = this.sprites.get(layer.name)!;
      const left = panX(sceneryView, travel, i, layer.width);
      const sourceStart = Math.max(0, left);
      const right = Math.min(layer.width, left + sceneryView);
      const ratio = img.naturalWidth / layer.width;
      const y = layer.top + (altitude - .5) * i * 6;
      // Crop to the part inside the camera; this avoids scaling a full 6k strip every frame.
      ctx.drawImage(img, sourceStart * ratio, 0, (right - sourceStart) * ratio, img.naturalHeight,
        sourceStart - left, y, right - sourceStart, img.naturalHeight / ratio);
      if (i === 3) this.rotors(ctx, sceneryView, travel, time);
    }
    ctx.setTransform(sx, 0, 0, sy, 0, 0);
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
      [685, 451, 215, 0.25, .16],
      [1675, 467, 228, 1.1, -.21],
      [2650, 410, 203, 0.55, .19],
      [3410, 482, 244, 0.9, -.18],
    ]) {
      const px = x - left;
      if (px + size < 0 || px - size > view) continue;
      ctx.save();
      ctx.translate(px, y);
      ctx.rotate(phase + t * speed);
      // The supplied modular gear is the only rotor. The ground cover is a different strip.
      const spriteHeight = size * gear.naturalHeight / gear.naturalWidth;
      drawAtWidth(ctx, gear, -size * 627 / 1254, -spriteHeight * 634 / 1254, size);
      ctx.restore();
    }
  }

  destroy(): void {
    this.disposed = true;
    this.sprites.clear();
  }
}
