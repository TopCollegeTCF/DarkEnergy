import { blackSilhouette } from './blackSilhouette';
import skyUrl from './eclipse-route/sky.webp?inline';
import farUrl from './eclipse-route/far.webp?inline';
import middleUrl from './eclipse-route/middle.webp?inline';
import nearUrl from './eclipse-route/near.webp?inline';
import foliageUrl from './eclipse-route/foreground.webp?inline';

const HEIGHT = 540;
const theme = [
  { url: farUrl, width: 2200, depth: 0.18 },
  { url: middleUrl, width: 2900, depth: 0.37 },
  { url: nearUrl, width: 3900, depth: 0.64 },
  { url: foliageUrl, width: 5000, depth: 0.92, silhouette: true },
];

async function load(url: string): Promise<HTMLImageElement> {
  const img = new Image();
  img.src = url;
  await img.decode();
  return img;
}

/** Five layers made exclusively from the Eclipse City v3 pack including its original sky. */
export class EclipseRouteBackdrop {
  private sky?: HTMLImageElement;
  private strips: (HTMLImageElement | HTMLCanvasElement)[] = [];

  async load(): Promise<void> {
    try {
      const [sky, ...strips] = await Promise.all([load(skyUrl), ...theme.map(p => load(p.url))]);
      this.strips = strips.map((image, i) => theme[i]?.silhouette ? blackSilhouette(image) : image);
      this.sky = sky;
    } catch {
      // Keep the existing gardens backdrop if an image could not be decoded.
    }
  }

  paint(ctx: CanvasRenderingContext2D, widthPx: number, heightPx: number, x: number, t: number): boolean {
    const sky = this.sky;
    if (!sky) return false;
    const unit = heightPx / HEIGHT;
    const width = widthPx / unit;
    ctx.setTransform(unit, 0, 0, unit, 0, 0);
    const scale = Math.max(width / sky.width, HEIGHT / sky.height) * 1.075;
    const w = sky.width * scale;
    const h = sky.height * scale;
    const skyX = -(w - width) * Math.min(0.74, 0.57 + x / 34000);
    ctx.drawImage(sky, skyX, (HEIGHT - h) * 0.45, w, h);

    // Veil low in the scene so the silhouetted platforms and glass player stay readable.
    const veil = ctx.createLinearGradient(0, 130, 0, HEIGHT);
    veil.addColorStop(0, 'rgba(86, 51, 120, 0)');
    veil.addColorStop(0.75, 'rgba(120, 78, 159, .25)');
    veil.addColorStop(1, 'rgba(67, 41, 98, .16)');
    ctx.fillStyle = veil;
    ctx.fillRect(0, 130, width, HEIGHT - 130);

    this.strips.forEach((img, i) => {
      const layer = theme[i]!;
      const shift = Math.max(0, x * layer.depth + (i === 0 ? Math.sin(t * .22) * 12 : 0));
      const shown = Math.min(width, layer.width - shift);
      if (shown <= 0) return;
      const ratio = img.width / layer.width;
      // Crop to the viewport rather than painting the full atlas each frame.
      ctx.drawImage(img, shift * ratio, 0, shown * ratio, img.height, 0, 0, shown, HEIGHT);
    });
    ctx.resetTransform();
    return true;
  }
}
