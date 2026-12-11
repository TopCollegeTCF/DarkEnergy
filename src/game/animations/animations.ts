import { Rectangle, Texture } from 'pixi.js';
import type { Engine } from '../../core/Engine';
import { clamp01 } from '../../core/math';
import clone from './clone.webp?inline';
import hazards from './hazards.webp?inline';
import environment from './environment.webp?inline';

const atlasUrls = { clone, hazards, environment };
const frameSize = 64;

/** Atlas clips are rows of 64px cells. Pose and object tweens use milliseconds. */
export const clips = {
  clony_idle: { atlas: 'clone', first: 0, count: 6, fps: 12, loop: true },
  clony_flap: { atlas: 'clone', first: 6, count: 6, fps: 28, loop: false },
  hazard_warning: { atlas: 'hazards', first: 0, count: 8, fps: 16, loop: true },
  environment_pollen: { atlas: 'environment', first: 0, count: 8, fps: 9, loop: true },
} as const;

export const timing = {
  clony_flap: 210, clony_impact: 260, clony_birth: 420, clony_resize: 430,
  saw_spin: 1800, bonus_float: 1350, egg_shimmer: 1700, portal_spin: 2400,
  bonus_collect: 420, portal_arrival: 850, portal_release: 990, portal_finish: 2400,
} as const;

export type ClipName = keyof typeof clips;
const frames = new WeakMap<Engine, Map<ClipName, Texture[]>>();

export function frameIndex(name: ClipName, elapsed: number, phase = 0): number {
  const clip = clips[name];
  const frame = Math.floor(Math.max(0, elapsed) * clip.fps / 1000 + phase);
  return clip.loop ? frame % clip.count : Math.min(frame, clip.count - 1);
}

export function animationFrames(engine: Engine, name: ClipName): readonly Texture[] {
  return frames.get(engine)?.get(name) ?? [];
}

export async function loadAnimations(engine: Engine): Promise<void> {
  const loaded = new Map<ClipName, Texture[]>();
  const atlases = await Promise.all(Object.entries(atlasUrls).map(async ([name, url]) => {
    const image = new Image();
    image.src = url;
    await image.decode();
    const base = Texture.from(image, true);
    engine.textures.set('animation-atlas:' + name, base);
    return [name, base] as const;
  }));
  const byName = new Map(atlases);
  for (const [name, clip] of Object.entries(clips) as [ClipName, typeof clips[ClipName]][]) {
    const source = byName.get(clip.atlas)!.source;
    loaded.set(name, Array.from({ length: clip.count }, (_, i) =>
      new Texture({ source, frame: new Rectangle((clip.first + i) * frameSize, 0, frameSize, frameSize) }),
    ));
  }
  frames.set(engine, loaded);
}

export function animationProgress(elapsed: number, duration: number): number {
  return clamp01(elapsed / duration);
}
