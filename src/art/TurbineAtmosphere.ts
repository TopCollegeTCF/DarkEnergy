const TAU = Math.PI * 2;
const copperLayers = new WeakMap<HTMLImageElement, HTMLCanvasElement>();

function copperLayer(image: HTMLImageElement): HTMLCanvasElement {
  const prior = copperLayers.get(image);
  if (prior) return prior;
  const canvas = document.createElement('canvas');
  canvas.width = image.naturalWidth;
  canvas.height = image.naturalHeight;
  const ctx = canvas.getContext('2d')!;
  ctx.filter = 'grayscale(1) sepia(.80) saturate(.72)';
  ctx.drawImage(image, 0, 0);
  copperLayers.set(image, canvas);
  return canvas;
}

function gantry(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, color: string): void {
  ctx.fillStyle = color;
  ctx.fillRect(x, y, w, h);
  ctx.strokeStyle = '#171a22';
  ctx.lineWidth = Math.max(2, w * 0.13);
  ctx.beginPath();
  for (let dy = w * 1.2; dy < h - w * 0.78; dy += w * 2.4) {
    ctx.moveTo(x + 2, y + dy);
    ctx.lineTo(x + w - 2, y + dy + w * 0.94);
    ctx.moveTo(x + w - 2, y + dy);
    ctx.lineTo(x + 2, y + dy + w * 0.94);
  }
  ctx.stroke();
}

function turbine(
  ctx: CanvasRenderingContext2D, x: number, y: number, radius: number,
  angle: number, proximity: number,
): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(0.90, 1);
  const a = radius;
  ctx.fillStyle = proximity > 0.6 ? '#211e27' : '#443333';
  ctx.fillRect(-a * 0.17, a * 0.80, a * 0.34, a * 1.42);
  ctx.fillStyle = '#302832';
  ctx.beginPath();
  ctx.moveTo(-a * .48, a * 1.65); ctx.lineTo(-a * .18, a * .72);
  ctx.lineTo(a * .20, a * .72); ctx.lineTo(a * .46, a * 1.65);
  ctx.closePath();
  ctx.fill();
  const housing = ctx.createRadialGradient(0, -a * .27, a * .27, 0, 0, a);
  housing.addColorStop(0, '#302730');
  housing.addColorStop(.83, '#27252c');
  housing.addColorStop(1, '#756052');
  ctx.strokeStyle = housing;
  ctx.lineWidth = a * .15;
  ctx.beginPath(); ctx.arc(0, 0, a * .925, 0, TAU); ctx.stroke();

  const interior = ctx.createRadialGradient(-a * .24, -a * .18, a * .1, 0, 0, a * .874);
  interior.addColorStop(0, '#776358');
  interior.addColorStop(.63, '#504347');
  interior.addColorStop(1, '#1e1d26');
  ctx.fillStyle = interior;
  ctx.beginPath(); ctx.arc(0, 0, a * .85, 0, TAU); ctx.fill();
  ctx.strokeStyle = '#a57c5c'; ctx.globalAlpha = .56;
  ctx.lineWidth = Math.max(1, a * .017);
  ctx.beginPath(); ctx.arc(0, 0, a * .973, Math.PI * 1.12, Math.PI * 1.89);ctx.stroke();
  ctx.globalAlpha = 1;

  ctx.save();
  ctx.rotate(angle);
  for (let i = 0; i < 6; i++) {
    ctx.rotate(TAU / 6);
    const blade = ctx.createLinearGradient(0, -a * .81, 0, a * .08);
    blade.addColorStop(0, '#211d25');
    blade.addColorStop(.50, '#3c3036');
    blade.addColorStop(1, '#715148');
    ctx.fillStyle = blade;
    ctx.beginPath();
    ctx.moveTo(-a * .06, -a * .10);
    ctx.bezierCurveTo(-a * .27, -a * .35, -a * .21, -a * .62, -a * .13, -a * .816);
    ctx.quadraticCurveTo(a * .07, -a * .85, a * .235, -a * .78);
    ctx.bezierCurveTo(a * .26, -a * .59, a * .15, -a * .33, a * .07, -a * .10);
    ctx.closePath(); ctx.fill();
  }
  ctx.restore();
  ctx.fillStyle = '#221d25';
  ctx.beginPath(); ctx.arc(0, 0, a * .16, 0, TAU); ctx.fill();
  ctx.strokeStyle = '#875e49'; ctx.lineWidth = Math.max(1.3, a * .019);
  ctx.beginPath(); ctx.arc(0, 0, a * .113, 0, TAU); ctx.stroke();
  for (let i = 0; i < 18; i++) {
    const theta = i / 18 * TAU;
    ctx.fillStyle = i % 6 === 1 ? '#ca9366' : '#4a3c40';
    ctx.beginPath();ctx.arc(Math.cos(theta) * a * .937, Math.sin(theta) * a * .937, a * .013, 0, TAU);ctx.fill();
  }
  ctx.restore();
}

/** Copper industrial valley, painted in the same logical frame as Eclipse Gardens. */
export function drawTurbineAtmosphere(
  ctx: CanvasRenderingContext2D, width: number, height: number,
  assets: ReadonlyMap<string, HTMLImageElement>, pan: number, lift: number, t: number,
): void {
  ctx.save();
  const sky = ctx.createLinearGradient(0, 0, 0, height);
  sky.addColorStop(0, '#171825');
  sky.addColorStop(.37, '#584444');
  sky.addColorStop(.69, '#ad7855');
  sky.addColorStop(1, '#2f252c');
  ctx.fillStyle = sky;
  ctx.fillRect(-1350, -380, width + 2700, height + 750);
  const furnace = ctx.createRadialGradient(735, 582, 32, 735, 582, 665);
  furnace.addColorStop(0, '#edb17b66');
  furnace.addColorStop(.47, '#c4875c35');
  furnace.addColorStop(1, '#c4875c00');
  ctx.fillStyle = furnace; ctx.fillRect(-200, 0, width + 400, height);
  ctx.save();
  const ruins = [['03_west', -42, 298], ['04_shade', 565, 336], ['05_east', 1070, 250],
    ['06_bottom', 0, 575], ['07_bridge', -65, 570]] as const;
  for (const [id, x, y] of ruins) {
    const image = assets.get(id);
    if (!image) continue;
    ctx.globalAlpha = id === '07_bridge' ? .22 : .39;
    ctx.drawImage(copperLayer(image), x - pan * 56, y);
  }
  ctx.restore();

  const drift = (pan - .5) * 210;
  ctx.globalAlpha = .37;
  turbine(ctx, 420 - drift * .55, 353, 83, t * .23 + 1.9, .3);
  turbine(ctx, 1100 - drift * .54, 314, 105, -t * .20 + 1.4, .45);
  ctx.globalAlpha = 1;

  const pillars = 64 - drift * .38;
  gantry(ctx, pillars, -60, 122, 1020, '#29242a');
  gantry(ctx, 1435 - drift * .62, -52, 126, 1112, '#30262c');
  ctx.fillStyle = '#24222c';
  ctx.fillRect(-270, 114, width + 540, 17);
  ctx.fillStyle = '#8e674e50';
  ctx.fillRect(-270, 111, width + 540, 2);
  ctx.globalAlpha = .62;
  turbine(ctx, 1299 - drift * .74, 560 - (lift - .5) * 27, 142, -t * .25 + 2.9, .68);
  ctx.globalAlpha = .89;
  turbine(ctx, 708 - drift, 530 - (lift - .5) * 32, 213, t * .26 + .8, .91);
  ctx.globalAlpha = 1;

  const smog = ctx.createLinearGradient(0, 480, 0, 930);
  smog.addColorStop(0, '#c99a7200');
  smog.addColorStop(.44, '#bf8e6c46');
  smog.addColorStop(.75, '#b9927855');
  smog.addColorStop(1, '#25253089');
  ctx.fillStyle = smog;ctx.fillRect(-650, 478, width + 1300, 510);
  ctx.fillStyle = '#181821';
  ctx.fillRect(-300, height - 157, width + 600, 13);
  for (let i = 0; i < 16; i++) {
    const x = i * 128 + 36 - drift * 1.20;
    ctx.fillRect(x, height - 144, 9, 106);
    ctx.fillStyle = '#9b6d48';
    ctx.fillRect(x - 9, height - 163, 19, 3);
    ctx.fillStyle = '#181821';
  }
  // Restrained floating embers: distinct from fixed, bright gameplay hazards.
  for (let i = 0; i < 29; i++) {
    const x = (97 * i * 1.48 + 420 * Math.sin(i * 2.1) + t * (8 + i % 4) + width * 2) % width;
    const y = 287 + (i * 43.8 % 525) + Math.sin(t * .93 + i * 2.3) * 12;
    ctx.globalAlpha = .17 + .13 * (1 + Math.sin(t * 2.5 + i));
    ctx.fillStyle = i % 4 === 1 ? '#ffb578' : '#bc957b';
    ctx.beginPath();ctx.arc(x, y, i % 4 === 1 ? 2 : 1.1, 0, TAU);ctx.fill();
  }
  ctx.restore();
}
