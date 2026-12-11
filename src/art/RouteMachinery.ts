import { Graphics, Sprite } from 'pixi.js';
import { TERRAIN_GROUPS } from '../core/Collision';
import { clamp01, Ease, lerp } from '../core/math';
import type { PhysicsWorld } from '../core/physics/PhysicsWorld';
import type { SceneContext } from '../core/scene/Scene';
import type { Clony } from '../entities/Clony';
import type { Level } from '../levels/schema';

const LEAF = 68;
const DECK = 10;
const OPEN_MS = 850;
const WARNING_MS = 290;
const FALL_MS = 1100;
const CYAN = 0x9deaf5;
const AMBER = 0xffbd76;

export class RouteMachinery {
  private readonly bridge?: { x: number; y: number; leaves: readonly [Graphics, Graphics] };
  private readonly ruin?: Sprite;
  private readonly rubble: Sprite[] = [];
  private readonly signals: Graphics;
  private readonly ruinX: number;
  private readonly ground: number;
  private readonly beacons: { x: number; y: number }[] = [];
  private readonly reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  private bridgeAge = -1;
  private bridgeSolid = false;
  private ruinAge = -1;
  private signalTime = 0;

  constructor(ctx: SceneContext, private readonly world: PhysicsWorld, level: Level) {
    const floor = level.platforms.find((platform) => platform.width > level.width * 0.65);
    this.ground = floor ? floor.y - floor.height / 2 : level.height - 44;
    this.ruinX = Math.min(level.spawn.x + 235, level.width * 0.24);
    const station = ctx.engine.textures.get('eclipse:station');
    if (station) {
      this.ruin = ctx.add('terrain', new Sprite(station));
      this.ruin.anchor.set(0.5, 1);
      this.ruin.scale.set(104 / station.width);
      this.ruin.position.set(this.ruinX, this.ground);
      this.ruin.alpha = 0.83;
      this.ruin.zIndex = -3;
    }

    const rock = ctx.engine.textures.get('eclipse:rubble');
    if (rock && this.ruin) {
      for (let i = 0; i < 10; i++) {
        const sprite = ctx.add('terrain', new Sprite(rock));
        sprite.anchor.set(0.5);
        sprite.scale.set((5 + (i % 4) * 2) / rock.width);
        sprite.visible = false;
        sprite.zIndex = -2;
        this.rubble.push(sprite);
      }
    }

    this.signals = ctx.add('items', new Graphics());
    this.signals.zIndex = -2;
    for (let x = level.spawn.x + 85; x < level.portal.x - 75; x += 116) {
      const ledge = level.platforms.find((p) => p.width < level.width * 0.65
        && p.y > this.ground * 0.55 && Math.abs(x - p.x) < p.width / 2 + 24);
      const y = ledge ? ledge.y - ledge.height / 2 - 64 : this.ground - 88;
      this.beacons.push({ x, y });
    }

    // Keep First Flight's tutorial geometry. Use the first low ledge on routes 02–04.
    const landing = level.platforms.find((p) => p.width < level.width * 0.25
      && p.x - p.width / 2 > level.spawn.x + 2 * LEAF + 85 && p.y > this.ground * 0.58);
    if (!landing || !['level-02', 'level-03', 'level-04'].includes(level.id)) return;
    const right = landing.x - landing.width / 2;
    const y = landing.y - landing.height / 2;
    const leaves = [this.makeLeaf(ctx, right - 2 * LEAF, y, 1), this.makeLeaf(ctx, right, y, -1)] as const;
    this.bridge = { x: right - LEAF, y, leaves };
  }

  private makeLeaf(ctx: SceneContext, x: number, y: number, direction: number): Graphics {
    const leaf = ctx.add('terrain', new Graphics());
    leaf.zIndex = 0;
    leaf.position.set(x, y);
    leaf.scale.x = direction;
    leaf.rotation = direction * 1.27;
    leaf.roundRect(0, 0, LEAF, DECK, 2).fill(0x282036)
      .stroke({ color: 0x9a77ae, alpha: 0.9, width: 1.2 });
    leaf.moveTo(4, 2).lineTo(LEAF - 5, 2).stroke({ color: CYAN, alpha: 0.7, width: 1 });
    for (let i = 9; i < LEAF - 5; i += 13) {
      leaf.rect(i, 5, 7, 2).fill({ color: 0xd5a3ea, alpha: 0.38 });
    }
    leaf.circle(0, DECK / 2, 6).fill(0x171420).stroke({ color: AMBER, alpha: 0.8, width: 1 });
    return leaf;
  }

  step(delta: number, members: readonly Clony[]): void {
    if (this.bridge && !this.bridgeSolid) {
      const { x, y } = this.bridge;
      if (this.bridgeAge < 0 && members.some((member) => Math.abs(member.x - x) < 280)) {
        this.bridgeAge = 0;
      }
      if (this.bridgeAge >= 0) this.bridgeAge = Math.min(OPEN_MS, this.bridgeAge + delta);
      const clear = this.bridgeAge === OPEN_MS && members.every((member) => {
        const clearance = 16 * member.state.size + 4;
        return Math.abs(member.x - x) > LEAF + clearance
          || member.y < y - clearance || member.y > y + DECK + clearance;
      });
      if (clear) {
        this.world.addStaticBox(x, y + DECK / 2, 2 * LEAF, DECK, {
          label: 'platform', friction: 0.6, restitution: 0, ...TERRAIN_GROUPS,
        });
        this.bridgeSolid = true;
      }
    }
    if (this.ruinAge < 0 && members.some((member) => Math.abs(member.x - this.ruinX) < 117)) {
      this.ruinAge = 0;
    }
    if (this.ruinAge >= 0) this.ruinAge = Math.min(WARNING_MS + FALL_MS, this.ruinAge + delta);
  }

  render(delta: number, view: { x: number; width: number }): void {
    if (!this.reducedMotion) this.signalTime += Math.min(delta, 50);
    if (this.bridge) {
      const progress = clamp01(this.bridgeAge / OPEN_MS);
      this.bridge.leaves.forEach((leaf, i) => {
        const travel = this.reducedMotion ? Number(progress === 1) : Ease.sineInOut(clamp01(progress * 1.15 - i * 0.15));
        leaf.rotation = (i === 0 ? 1 : -1) * lerp(1.27, 0, travel);
      });
    }

    const g = this.signals.clear();
    for (const [i, { x, y }] of this.beacons.entries()) {
      if (x < view.x - 25 || x > view.x + view.width + 25) continue;
      const nearBridge = this.bridge && Math.abs(x - this.bridge.x) < 245;
      const color = nearBridge && !this.bridgeSolid ? AMBER : CYAN;
      const phase = this.reducedMotion ? 0.68 : 0.36 + 0.64 * (0.5 + 0.5 * Math.sin(this.signalTime / 185 - i * 1.08)) ** 2;
      g.circle(x, y, 12).fill({ color, alpha: phase * 0.10 });
      g.moveTo(x - 4, y - 4).lineTo(x + 2, y).lineTo(x - 4, y + 4)
        .stroke({ width: 1.7, color, alpha: phase * 0.86 });
    }
    this.renderRuin(g);
  }

  private renderRuin(g: Graphics): void {
    if (!this.ruin || this.ruinAge < 0) return;
    const age = this.ruinAge;
    const warning = age < WARNING_MS;
    const fallen = age >= WARNING_MS + FALL_MS;
    const collapse = clamp01((age - WARNING_MS) / 620);
    this.ruin.x = this.ruinX + (warning && !this.reducedMotion ? Math.sin(age / 17) * 2.8 : 0);
    this.ruin.y = this.ground + (this.reducedMotion ? Number(!warning) : Ease.cubicOut(collapse)) * 14;
    this.ruin.rotation = this.reducedMotion ? 0 : collapse * 0.13;
    if (warning) {
      g.circle(this.ruinX, this.ground - 64, 5).fill({ color: AMBER, alpha: 0.76 });
    }
    for (const [i, piece] of this.rubble.entries()) {
      const fall = (age - WARNING_MS - i * 31) / (530 + (i % 4) * 65);
      piece.visible = !this.reducedMotion && !fallen && fall >= 0 && fall < 1;
      if (!piece.visible) continue;
      const x = this.ruinX + (i % 2 ? 1 : -1) * (9 + i * 3 + fall * 21);
      const y = this.ground - (42 + i % 4 * 5) * (1 - fall ** 2);
      piece.position.set(x, y);
      piece.rotation = fall * ((i % 2 ? 1 : -1) * 4);
      piece.alpha = clamp01((1 - fall) * 6);
      if (fall > 0.7) g.ellipse(x, this.ground - 2, 12 * fall, 3)
        .fill({ color: 0xd8bcf0, alpha: (1 - fall) * 0.46 });
    }
  }
}
