import gear from './mist-approved/gear.webp?inline';
import vine from './mist-approved/vine.webp?inline';
import rosette from './mist-approved/rosette.webp?inline';

const urls = { gear, vine, rosette };
export type MistSprite = keyof typeof urls;
export const mistSpriteIds = Object.keys(urls) as MistSprite[];
const decoded = new Map<MistSprite, Promise<HTMLImageElement>>();

export function loadMistSprite(id: MistSprite): Promise<HTMLImageElement> {
  const pending = decoded.get(id);
  if (pending) return pending;
  const image = new Image();
  image.src = urls[id];
  const loaded = image.decode().then(() => image);
  decoded.set(id, loaded);
  return loaded;
}
