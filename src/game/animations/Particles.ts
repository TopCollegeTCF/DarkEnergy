import { Sprite } from 'pixi.js';
import type { SceneContext } from '../../core/scene/Scene';
import { animationFrames, frameIndex } from './animations';

const CAPACITY = 144;
const effects = {
  impact: { count: 8, speed: 73, gravity: 97, life: 360 },
  death: { count: 15, speed: 144, gravity: 122, life: 510 },
  bonus: { count: 14, speed: 101, gravity: 0, life: 440 },
  egg: { count: 12, speed: 105, gravity: 0, life: 470 },
  mine: { count: 32, speed: 216, gravity: 154, life: 650 },
  portal: { count: 36, speed: 175, gravity: 0, life: 730 },
} as const;

interface Particle {
  sprite: Sprite;
  age: number;
  life: number;
  vx: number;
  vy: number;
  gravity: number;
  spin: number;
}

export class Particles {
  private readonly pool: Particle[];
  private readonly frames;
  private sequence = 0;

  constructor(ctx: SceneContext) {
    this.frames = animationFrames(ctx.engine, 'environment_pollen');
    this.pool = Array.from({ length: CAPACITY }, () => {
      const sprite = ctx.add('fx', new Sprite(this.frames[0]));
      sprite.anchor.set(0.5);
      sprite.visible = false;
      return { sprite, age: 0, life: 0, vx: 0, vy: 0, gravity: 0, spin: 0 };
    });
  }

  emit(kind: keyof typeof effects, x: number, y: number, tint: number, normal?: { x: number; y: number }): void {
    const config = effects[kind];
    let remaining: number = config.count;
    for (const p of this.pool) {
      if (p.sprite.visible) continue;
      const seed = ++this.sequence;
      const angle = normal ? Math.atan2(-normal.y, -normal.x) + Math.sin(seed * 3.17) * 1.18 : seed * 2.39996;
      const vx = Math.cos(angle), vy = Math.sin(angle);
      const speed = config.speed * (0.53 + (seed % 11) / 17);
      const distance = kind === 'portal' ? 45 + seed % 55 : 0;
      p.sprite.position.set(x + vx * distance, y + vy * distance);
      p.vx = vx * speed;
      p.vy = vy * speed;
      p.life = config.life * (0.7 + (seed % 6) * 0.06);
      if (distance) {
        p.vx = -vx * distance * 1000 / p.life;
        p.vy = -vy * distance * 1000 / p.life;
      }
      p.age = 0;
      p.gravity = config.gravity;
      p.spin = (seed % 2 ? -1 : 1) * 4;
      p.sprite.alpha = 1;
      p.sprite.rotation = angle;
      p.sprite.scale.set((kind === 'mine' && seed % 4 === 0 ? 1.1 : 0.38) + (seed % 5) * 0.095);
      p.sprite.tint = kind === 'mine' && seed % 4 === 0 ? 0x79708b : tint;
      p.sprite.visible = true;
      if (!--remaining) break;
    }
  }

  update(delta: number): void {
    const dt = delta / 1000;
    for (const p of this.pool) {
      const { sprite } = p;
      if (!sprite.visible) continue;
      p.age += delta;
      if (p.age >= p.life) { sprite.visible = false; continue; }
      sprite.x += p.vx * dt;
      sprite.y += p.vy * dt;
      p.vy += p.gravity * dt;
      sprite.rotation += p.spin * dt;
      sprite.alpha = 1 - (p.age / p.life) ** 2;
      const frame = this.frames[frameIndex('environment_pollen', p.age)];
      if (frame) sprite.texture = frame;
    }
  }
}
