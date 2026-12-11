export type ForegroundMaterial = 'garden' | 'leaf' | 'wood' | 'metal' | 'stone' | 'fungus';

const paints: Record<ForegroundMaterial, { light: string; middle: string; dark: string; rim: string }> = {
  garden: { light: '#4d8d85', middle: '#325860', dark: '#292942', rim: '#93c8b3' },
  leaf:   { light: '#68a388', middle: '#3e7265', dark: '#27473f', rim: '#b0d1a1' },
  wood:   { light: '#806e92', middle: '#594665', dark: '#372c49', rim: '#b49cc2' },
  metal:  { light: '#9e7a7f', middle: '#77535b', dark: '#472f43', rim: '#dbb1a2' },
  stone:  { light: '#8b90b3', middle: '#5d6386', dark: '#343b5b', rim: '#bfc3de' },
  fungus: { light: '#b37f9d', middle: '#845170', dark: '#56334d', rim: '#e9b0c1' },
};

/** Reuse the artwork's exact shape, with a lit face and a small directional rim.
 * Prepared at load time; parallax and Pixi never recolor an image per frame.
 */
export function colorForeground(image: HTMLImageElement, material: ForegroundMaterial): HTMLCanvasElement {
  const { naturalWidth: w, naturalHeight: h } = image;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  const paint = paints[material];
  const face = ctx.createLinearGradient(w * .54, 0, w * .46, h);
  face.addColorStop(0, paint.light);
  face.addColorStop(.58, paint.middle);
  face.addColorStop(1, paint.dark);
  ctx.drawImage(image, 0, 0);
  ctx.globalCompositeOperation = 'source-in';
  ctx.fillStyle = face;
  ctx.fillRect(0, 0, w, h);

  // The atlas groups the props into one strip. Use a gentle warm accent between gardens.
  if (material === 'garden') {
    const warmth = ctx.createLinearGradient(0, 0, w, 0);
    for (const [stop, alpha] of [[0, 0], [.17, 0], [.23, .42], [.28, 0], [.47, 0], [.55, .4],
      [.60, .4], [.66, 0], [.76, 0], [.80, .38], [.86, 0], [1, 0]] as const) {
      warmth.addColorStop(stop, `rgba(141, 91, 112, ${alpha})`);
    }
    ctx.globalCompositeOperation = 'source-atop';
    ctx.fillStyle = warmth;
    ctx.fillRect(0, h * 0.62, w, h * 0.38);
  }

  // Color inside the edge only; keep transparent gaps and soft antialiasing.
  const rim = document.createElement('canvas');
  rim.width = w;
  rim.height = h;
  const edge = rim.getContext('2d')!;
  const offset = Math.max(1, Math.min(3, Math.round(h / 180)));
  edge.drawImage(image, 0, 0);
  edge.globalCompositeOperation = 'destination-out';
  edge.drawImage(image, offset, offset * 1.5);
  edge.globalCompositeOperation = 'source-in';
  edge.fillStyle = paint.rim;
  edge.fillRect(0, 0, w, h);
  ctx.globalCompositeOperation = 'source-atop';
  ctx.globalAlpha = material === 'garden' ? .48 : .56;
  ctx.drawImage(rim, 0, 0);
  return canvas;
}
