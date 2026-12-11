import { Sprite, Texture } from 'pixi.js';
import type { Engine } from '../../backend/engine/core/Engine';
import type { SceneContext } from '../../backend/engine/core/scene/Scene';
import type { Level } from '../levels/schema';

const assets = import.meta.glob<string>('./tigrib-foreground/*.webp', {
  import: 'default', query: '?inline', eager: true,
});

export async function loadTigribDecoration(engine: Engine): Promise<void> {
  await Promise.all(Object.entries(assets).map(async ([path, url]) => {
    const key = 'tigrib:' + path.slice(path.lastIndexOf('/') + 1, -5);
    const image = new Image();
    image.src = url;
    try {
      await image.decode();
      engine.textures.set(key, Texture.from(image, true));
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
    sprite.scale.set(data.flipX ? -magnification : magnification, magnification);
    // These are foreground assets even when sorted behind gameplay for readability.
    if (data.asset.startsWith('fg-')) {
      sprite.tint = 0x000000;
    } else {
      sprite.alpha = data.alpha;
    }
    sprite.zIndex = data.depth > 10 ? data.depth : -7 + data.depth / 20;
  }
}
