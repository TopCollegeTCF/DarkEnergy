import { Sprite, Texture } from 'pixi.js';
import { colorForeground, type ForegroundMaterial } from './colorForeground';
import { loadMistSprite, type MistSprite } from './MistApprovedArt';
import sourceMap from './tigrib-foreground/sources.json';
import type { Engine } from '../core/Engine';
import type { SceneContext } from '../core/scene/Scene';
import type { Level } from '../levels/schema';

const assets = import.meta.glob<string>('./tigrib-foreground/*.webp', {
  import: 'default', query: '?inline', eager: true,
});

const approved: Readonly<Record<string, { sprite: MistSprite; width: number; height: number }>> = {
  'fg-07': { sprite: 'rosette', width: 480, height: 356 },
  'fg-09': { sprite: 'vine', width: 326, height: 360 },
};

function decorationMaterial(id: string): ForegroundMaterial {
  const path = (sourceMap as Record<string, string>)[id] ?? '';
  if (path.includes('/mushrooms/')) return 'fungus';
  if (path.includes('/rocks-rubble/')) return 'stone';
  if (path.includes('/structures-debris/')) return 'metal';
  if (path.includes('/trees-roots/')) return 'wood';
  return 'leaf';
}

export async function loadTigribDecoration(engine: Engine): Promise<void> {
  await Promise.all(Object.entries(assets).map(async ([path, url]) => {
    const id = path.slice(path.lastIndexOf('/') + 1, -5);
    const key = 'tigrib:' + id;
    const replacement = approved[id];
    if (replacement) {
      try {
        const image = await loadMistSprite(replacement.sprite);
        engine.textures.set(key, Texture.from(image, true));
        return;
      } catch {
        // Fall back to the original sprite if the approved texture fails to decode.
      }
    }
    const image = new Image();
    image.src = url;
    try {
      await image.decode();
      const source = id.startsWith('fg-') ? colorForeground(image, decorationMaterial(id)) : image;
      engine.textures.set(key, Texture.from(source, true));
    } catch {
      // A decorative asset must not block gameplay.
    }
  }));
}

export function drawTigribDecoration(ctx: SceneContext, level: Level): void {
  for (const data of level.decorations ?? []) {
    const texture = ctx.engine.textures.get('tigrib:' + data.asset);
    if (!texture) continue;
    const sprite = ctx.add(data.depth > 10 ? 'foreground' : 'terrain', new Sprite(texture));
    sprite.label = 'landmark:' + data.id;
    sprite.anchor.set(0.5, data.y <= 32 ? 0 : 1);
    sprite.position.set(data.x, data.y);
    // Atlas textures are compact; keep sizes in the authoring scale, not pixels of WebP.
    const magnification = data.scale * 3.2;
    const replacement = approved[data.asset];
    const sx = replacement ? replacement.width / texture.width : 1;
    const sy = replacement ? replacement.height / texture.height : 1;
    sprite.scale.set((data.flipX ? -magnification : magnification) * sx, magnification * sy);
    sprite.alpha = data.alpha;
    sprite.zIndex = data.depth > 10 ? data.depth : -7 + data.depth / 20;
  }
}
