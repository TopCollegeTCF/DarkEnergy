import { Graphics, Sprite, Texture } from 'pixi.js';
import type { Engine } from '../core/Engine';
import { clamp01 } from '../core/math';
import type { SceneContext } from '../core/scene/Scene';
import type { Clony } from '../entities/Clony';
import type { Level } from '../levels/schema';
import { animationFrames, frameIndex } from '../game/animations/animations';

const assets = import.meta.glob<string>('./eclipse-motion/*.webp', {
  import: 'default', query: '?inline', eager: true,
});

export async function loadEclipseScenery(engine: Engine): Promise<void> {
  await Promise.all(Object.entries(assets).map(async ([path, url]) => {
    const name = path.slice(path.lastIndexOf('/') + 1, -5);
    if (name === 'cloud') return;
    const image = new Image();
    image.src = url;
    try {
      await image.decode();
      engine.textures.set('eclipse:' + name, Texture.from(image, true));
    } catch (error) {
      console.warn('Eclipse City scenery asset could not be decoded', name, error);
    }
  }));
}

/** Decorative silhouettes and effects stay outside the physics world. */
export class EclipseScenery {
  private readonly gears: Sprite[] = [];
  private readonly plants: { sprite: Sprite; bend: number }[] = [];
  private readonly falls: { x: number; top: number; height: number }[] = [];
  private readonly effects: Graphics;
  private readonly pollen: Sprite[] = [];
  private readonly pollenFrames;
  private readonly portal: Level['portal'];
  private readonly reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  private time = 0;
  private gearAngle = 0;
  private activation = 0;

  constructor(ctx: SceneContext, level: Level) {
    this.portal = level.portal;
    this.pollenFrames = animationFrames(ctx.engine, 'environment_pollen');
    const { x, y } = this.portal;
    const add = (name: string, px: number, py: number, width: number, zIndex: number, anchorY = 1) => {
      const texture = ctx.engine.textures.get('eclipse:' + name);
      if (!texture) return undefined;
      const sprite = ctx.add('terrain', new Sprite(texture));
      sprite.anchor.set(0.5, anchorY);
      sprite.position.set(px, py);
      sprite.scale.set(width / texture.width);
      sprite.zIndex = zIndex;
      return sprite;
    };

    const station = add('station', x, y + 71, 220, -9);
    if (station) station.alpha = 0.77;
    for (const [direction, offset, gearWidth] of [[-1, 52, 33], [1, 49, 39]] as const) {
      const pipe = add('pipe', x + direction * 84, y + 71, 105, -8);
      if (pipe) {
        pipe.alpha = 0.72;
        pipe.scale.x *= direction;
      }
      const gear = add('gear', x + direction * offset, y + 18, gearWidth, -1, 0.5);
      if (gear) this.gears.push(gear);
    }

    const floor = level.platforms.find((platform) => platform.width > level.width * 0.65);
    const ground = floor ? floor.y - floor.height / 2 : level.height - 44;
    for (let px = level.spawn.x + 185, i = 0; px < x - 165; px += 212, i++) {
      const plant = add(i % 2 ? 'fern' : 'reeds', px, ground + 5, 28 + (i % 3) * 11, -1);
      if (plant) {
        plant.alpha = 0.70;
        this.plants.push({ sprite: plant, bend: 0 });
      }
    }
    for (const fraction of [0.28, 0.72]) {
      const fx = level.width * fraction;
      const waterfall = add('falls', fx, ground + 4, 78, -8);
      if (waterfall) {
        waterfall.height = 112;
        waterfall.alpha = 0.58;
        this.falls.push({ x: fx, top: waterfall.y - waterfall.height, height: waterfall.height });
      }
    }
    this.effects = ctx.add('terrain', new Graphics());
    this.effects.zIndex = -7;
    if (this.pollenFrames[0]) {
      for (let i = 0; i < 19; i++) {
        const mote = ctx.add('terrain', new Sprite(this.pollenFrames[0]));
        mote.anchor.set(0.5);
        mote.scale.set(0.17 + i % 4 * 0.035);
        mote.zIndex = -6;
        this.pollen.push(mote);
      }
    }
  }

  activate(): void {
    this.activation = 1;
  }

  update(deltaMs: number, members: readonly Clony[], view: { x: number; width: number }): void {
    const dt = Math.min(deltaMs, 50) / 1000;
    if (!this.reducedMotion) {
      this.time += dt;
      if (this.activation) this.activation += dt;
      const charge = clamp01((this.activation - 1) / 0.85);
      this.gearAngle += dt * (0.32 + charge * 4);
      this.gears.forEach((gear, i) => { gear.rotation = this.gearAngle * (i === 0 ? 1 : -0.85); });
      for (const [i, plant] of this.plants.entries()) {
        const { sprite } = plant;
        if (sprite.x < view.x - 100 || sprite.x > view.x + view.width + 100) continue;
        let push = 0;
        for (const { pose } of members) {
          const dx = sprite.x - pose.x;
          const dy = sprite.y - 20 - pose.y;
          const proximity = clamp01(1 - Math.hypot(dx, dy) / 82);
          if (proximity > Math.abs(push)) push = Math.sign(dx || 1) * proximity;
        }
        const target = Math.sin(this.time * 2.4 + i * 0.57) * 0.06 + push * 0.37;
        plant.bend += (target - plant.bend) * (1 - Math.exp(-dt * 9));
        sprite.skew.x = plant.bend;
      }
    }
    this.paintEffects(view);
    for (const [i, mote] of this.pollen.entries()) {
      const cell = Math.floor(view.x / 104);
      const n = cell + ((i - cell % 19 + 19) % 19);
      mote.visible = !this.reducedMotion && n * 104 < view.x + view.width + 105;
      if (!mote.visible) continue;
      mote.position.set(n * 104 + Math.sin(this.time * 0.6 + n) * 34,
        105 + n * 47 % 320 + Math.cos(this.time * 0.8 + n) * 18);
      mote.alpha = 0.2 + (n % 4) * 0.08;
      const frame = this.pollenFrames[frameIndex('environment_pollen', this.time * 1000, i % 8)];
      if (frame) mote.texture = frame;
    }
  }

  private paintEffects(view: { x: number; width: number }): void {
    const g = this.effects.clear();
    for (const fall of this.falls) {
      if (fall.x < view.x - 80 || fall.x > view.x + view.width + 80) continue;
      for (let i = 0; i < 17; i++) {
        const phase = (this.time * (0.45 + (i % 4) * 0.09) + i * 0.618) % 1;
        const x = fall.x + ((i * 13) % 35) - 17;
        const y = fall.top + phase * fall.height;
        g.moveTo(x, y).lineTo(x + 0.7, Math.min(y + 7, fall.top + fall.height))
          .stroke({ color: 0xcef3ff, alpha: 0.22 * Math.sin(Math.PI * phase), width: 0.8 });
      }
      for (let i = 0; i < 7; i++) {
        const phase = (this.time * 0.35 + i / 7) % 1;
        const x = fall.x + (i % 2 === 0 ? -1 : 1) * phase * 54;
        g.ellipse(x, fall.top + fall.height - phase * 13, 16 + 18 * phase, 4 + phase * 6)
          .fill({ color: 0xbeb3f4, alpha: Math.sin(Math.PI * phase) * 0.065 });
      }
    }
    if (!this.activation) return;
    const { x, y } = this.portal;
    const charge = this.reducedMotion ? 1 : clamp01((this.activation - 1) / 0.85);
    for (const side of [-1, 1]) {
      for (let i = 0; i < 12; i++) {
        const distance = i * 7;
        const lit = clamp01(charge * 1.45 - i / 13);
        g.roundRect(x + side * (21 + distance) - 2, y + 28 + distance * 0.42, 4, 3, 1)
          .fill({ color: 0xadeeff, alpha: lit * 0.9 });
      }
      for (let i = 0; i < 7; i++) {
        const phase = (this.time * 1.8 + i / 7) % 1;
        g.circle(x + side * (51 + phase * (8 + 5 * i)), y + 16 - phase * 24 + phase ** 2 * 18, 1.1)
          .fill({ color: 0xffc28e, alpha: this.reducedMotion ? 0 : (1 - phase) * charge });
      }
    }
  }
}
