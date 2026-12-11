/** Discard all color and retain the original mask, including antialiased edges. */
export function blackSilhouette(image: HTMLImageElement): HTMLCanvasElement {
  const silhouette = document.createElement('canvas');
  silhouette.width = image.naturalWidth;
  silhouette.height = image.naturalHeight;
  const ctx = silhouette.getContext('2d')!;
  ctx.drawImage(image, 0, 0);
  ctx.globalCompositeOperation = 'source-in';
  ctx.fillStyle = '#000000';
  ctx.fillRect(0, 0, silhouette.width, silhouette.height);
  return silhouette;
}
