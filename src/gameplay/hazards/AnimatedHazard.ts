import { Graphics, Sprite } from 'pixi.js';
import { TEXTURES } from '../../art/textures';
import { clamp01 } from '../../core/math';
import type { SceneContext } from '../../core/scene/Scene';
import type { Clony } from '../../entities/Clony';
import { animationFrames, frameIndex } from '../../game/animations/animations';
import { PHYSICS } from '../../game/config';
import type { HazardType, Level } from '../../levels/schema';

export const HAZARD_TIMING = {
  mine: { warning: 760, active: 300, range: 88 },
  turret: { warning: 820, active: 620, range: 285 },
  laser: { warning: 1020, active: 450, range: 290 },
  rock: { warning: 750, active: 830, range: 165 },
  freeze: { warning: 1000, active: 550, range: 245 },
  flame: { warning: 850, active: 460, range: 180 },
  'spike-launcher': { warning: 840, active: 600, range: 220 },
  saw: { warning: 0, active: 0, range: 125 },
  spike: { warning: 720, active: 540, range: 125 },
} as const satisfies Record<HazardType, { warning: number; active: number; range: number }>;

type Hazard = Level['hazards'][number];

export class AnimatedHazard {
  private readonly art: Graphics;
  private readonly icon: Sprite;
  private readonly warning: number;
  private readonly config: typeof HAZARD_TIMING[HazardType];
  private readonly warningFrames;
  private age = -1;
  private angle = Math.PI;
  private targetAngle = Math.PI;
  private attackFired = false;
  private readonly oneShot: boolean;

  constructor(ctx: SceneContext, private readonly hazard: Hazard) {
    const { x, y, type } = hazard;
    this.config = HAZARD_TIMING[type];
    this.warning = hazard.warningMs ?? this.config.warning;
    this.oneShot = type === 'mine' || type === 'rock';
    this.warningFrames = animationFrames(ctx.engine, 'hazard_warning');
    this.art = ctx.add('items', new Graphics());
    this.art.position.set(x, y);
    this.icon = ctx.add('items', new Sprite(ctx.engine.texture(TEXTURES.mine)));
    this.icon.position.set(x, y);
    this.icon.anchor.set(0.5);
  }

  step(delta: number, members: readonly Clony[], hit: (member: Clony) => void, blast: (x: number, y: number) => void): void {
    const { x, y, type } = this.hazard;
    const end = this.warning + this.config.active;
    if (this.oneShot && this.age >= end) return;
    if (this.age < 0) {
      const target = members.find((member) => Math.hypot(member.x - x, member.y - y) < this.config.range);
      if (!target) return;
      this.targetAngle = Math.atan2(target.y - y, target.x - x);
      this.angle = this.targetAngle + 0.62;
      this.age = 0;
      this.attackFired = false;
    }
    this.age = Math.min(end + 1100, this.age + delta);
    if (this.age < this.warning) {
      this.angle += (this.targetAngle - this.angle) * (1 - Math.exp(-delta / 110));
      return;
    }
    this.angle = this.targetAngle;
    if (this.age >= end + 1100) { this.age = -1; return; }
    if (this.age >= end) return;
    if (!this.attackFired) {
      this.attackFired = true;
      if (type === 'mine') blast(x, y);
    }
    for (const member of members) {
      const radius = PHYSICS.cloneRadius * member.state.size;
      const dx = member.x - x;
      const dy = member.y - y;
      if (type === 'mine') {
        if (Math.hypot(dx, dy) < 52 + radius) hit(member);
        continue;
      }
      const p = this.progress;
      if (type === 'spike') {
        const height = this.hazard.height ?? 30;
        const tip = height / 2 - height * Math.sin(Math.PI * p) ** 0.55;
        if (Math.abs(dx) < (this.hazard.width ?? 62) / 2 + radius
          && dy > tip - radius && dy < height / 2 + radius) hit(member);
        continue;
      }
      if (type === 'rock') {
        if (Math.hypot(dx, dy - p ** 2 * this.config.range * 2) < 17 + radius) hit(member);
        continue;
      }
      const along = dx * Math.cos(this.angle) + dy * Math.sin(this.angle);
      const across = Math.abs(dx * Math.sin(this.angle) - dy * Math.cos(this.angle));
      const moving = type === 'turret' || type === 'spike-launcher';
      const distance = this.config.range * p;
      if (across < radius + 5 && (moving
        ? Math.abs(along - distance) < radius + 11
        : along >= -radius && along <= this.config.range + radius)) hit(member);
    }
  }

  private get progress(): number {
    return clamp01((this.age - this.warning) / this.config.active);
  }

  render(): void {
    const { x, y, type } = this.hazard;
    const g = this.art.clear();
    const color = type === 'freeze' ? 0x9feaff : type === 'flame' ? 0xffb05c : 0xff785d;
    const charging = this.age >= 0 && this.age < this.warning;
    const live = this.age >= this.warning && this.progress < 1;
    const charge = clamp01(this.age / this.warning);
    const frame = this.warningFrames[frameIndex('hazard_warning', this.age * (1 + charge * 2))];
    this.icon.visible = charging && Boolean(frame);
    if (frame) this.icon.texture = frame;
    this.icon.scale.set(0.67 + charge * 0.27);
    this.icon.alpha = 0.65 + charge * 0.35;

    if (type === 'spike') {
      const width = this.hazard.width ?? 62;
      const height = this.hazard.height ?? 30;
      const base = height / 2;
      const extension = live ? height * Math.sin(Math.PI * this.progress) ** 0.55 : 3 + charge * 4;
      g.rect(-width / 2, base - 2, width, 5).fill(0x261525).stroke({ color, width: 1 });
      for (let i = 0; i < 5; i++) {
        const left = -width / 2 + i * width / 5;
        g.poly([left, base, left + width / 10, base - extension, left + width / 5, base])
          .fill(0x30223b).stroke({ color, width: 1.4, alpha: 0.78 });
      }
      return;
    }

    if (type === 'mine') {
      if (this.age < this.warning) {
        g.circle(0, 0, 11).fill(0x261525).stroke({ width: 2, color, alpha: 0.72 });
        g.circle(0, 0, 3).fill({ color, alpha: 0.55 + charge * 0.45 });
      } else if (live) {
        g.circle(0, 0, 13 + this.progress * 53).stroke({ width: 4, color, alpha: 1 - this.progress });
      }
      return;
    }

    if (type === 'rock') {
      if (this.progress >= 1) return;
      const jitter = charging ? Math.sin(this.age * 0.085) * charge * 4 : 0;
      const fall = this.progress ** 2 * this.config.range * 2;
      g.poly([-18 + jitter, -13 + fall, 9 + jitter, -15 + fall, 18, fall + 1, 5, fall + 16, -14, fall + 8])
        .fill(0x362639).stroke({ width: 1.5, color, alpha: 0.7 });
      if (charging) {
        for (let i = 0; i < 6; i++) {
          g.circle((i - 3) * 5, 15 + (this.age * 0.1 + i * 7) % 35, 1.7)
            .fill({ color: 0xe9c9b6, alpha: charge * 0.7 });
        }
      }
      return;
    }

    g.circle(0, 0, 12).fill(0x2a1d36).stroke({ color, width: 1.4, alpha: 0.72 });
    const cx = Math.cos(this.angle);
    const cy = Math.sin(this.angle);
    g.moveTo(0, 0).lineTo(cx * 21, cy * 21).stroke({ color, width: 5, alpha: 0.8 });
    if (charging) {
      const aimX = Math.cos(this.targetAngle) * this.config.range;
      const aimY = Math.sin(this.targetAngle) * this.config.range;
      g.moveTo(0, 0).lineTo(aimX, aimY).stroke({ color, width: 1.2 + charge, alpha: 0.25 + charge * 0.45 });
    }
    if (live && (type === 'turret' || type === 'spike-launcher')) {
      const distance = this.progress * this.config.range;
      const px = cx * distance, py = cy * distance;
      if (type === 'spike-launcher') {
        g.poly([px + cx * 11, py + cy * 11, px - cx * 11 + cy * 5, py - cy * 11 - cx * 5,
          px - cx * 11 - cy * 5, py - cy * 11 + cx * 5]).fill(color);
      } else {
        g.moveTo(px - cx * 13, py - cy * 13).lineTo(px + cx * 9, py + cy * 9)
          .stroke({ color, width: 4, alpha: 0.94 });
      }
      g.circle(cx * 19, cy * 19, 8).fill({ color, alpha: (1 - this.progress) ** 4 });
    } else if (live) {
      g.moveTo(0, 0).lineTo(cx * this.config.range, cy * this.config.range)
        .stroke({ color, width: 13, alpha: 0.42 })
        .moveTo(0, 0).lineTo(cx * this.config.range, cy * this.config.range)
        .stroke({ color: 0xfff0ec, width: 4, alpha: 0.88 });
    } else if (type === 'freeze' && this.age >= this.warning && this.age < this.warning + this.config.active + 600) {
      for (let i = 1; i < 10; i++) g.star(cx * i * 22, cy * i * 22, 4, 3 + i % 3)
        .fill({ color, alpha: 0.48 });
    }
    this.icon.position.set(x, y);
  }
}
