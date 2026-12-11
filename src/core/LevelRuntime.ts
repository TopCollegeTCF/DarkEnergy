import { Graphics, Sprite } from 'pixi.js';
import type { Palette } from '../art/palette';
import { TEXTURES } from '../art/textures';
import { HAZARD_LABEL_PREFIX } from '../gameplay/hazards';
import { AnimatedHazard } from '../gameplay/hazards/AnimatedHazard';
import type { Clony } from '../entities/Clony';
import { timing } from '../game/animations/animations';
import { EGG_LABEL } from '../gameplay/objectives';
import { PORTAL_LABEL } from '../gameplay/portals';
import { POWERUP_COLORS, POWERUP_LABEL_PREFIX } from '../gameplay/powerups';
import type { Level, PowerUpType } from '../levels/schema';
import { SENSOR_GROUPS, TERRAIN_GROUPS } from './Collision';
import type { PhysicsCollider, PhysicsWorld } from './physics/PhysicsWorld';
import type { SceneContext } from './scene/Scene';

interface SensorObject {
  collider: PhysicsCollider;
  sprite: Sprite;
  originY: number;
  halo?: Graphics;
}

export interface CollectedPowerUp {
  type: PowerUpType;
  x: number;
  y: number;
}

/**
 * Всё, что относится к конкретному уровню: коллайдеры рельефа, сенсоры
 * и их визуал. GameScene остаётся оркестратором и не знает, как устроен уровень.
 */
export class LevelRuntime {
  eggsCollected = 0;

  private readonly colliders: PhysicsCollider[] = [];
  private readonly powerups: SensorObject[] = [];
  private readonly eggs: SensorObject[] = [];
  private readonly saws: Sprite[] = [];
  private readonly traps: AnimatedHazard[] = [];
  private readonly spikeRows: { art: Graphics; y: number }[] = [];
  private portalVortex?: Graphics;
  private time = 0;

  constructor(
    private readonly ctx: SceneContext,
    private readonly world: PhysicsWorld,
    readonly level: Level,
    private readonly palette: Palette,
    drawPlatforms = true,
  ) {
    this.createPlatforms(drawPlatforms);
    this.createHazards();
    this.createPowerUps();
    this.createEggs();
    this.createPortal();
  }

  get eggsTotal(): number {
    return this.level.eggs.length;
  }

  /** Анимация декораций уровня (кадр). */
  update(deltaMs: number): void {
    this.time += deltaMs;
    for (const saw of this.saws) saw.rotation = this.time * Math.PI * 2 / timing.saw_spin;
    for (const { art, y } of this.spikeRows) art.y = y + (1 + Math.sin(this.time / 140)) * 1.5;
    for (const trap of this.traps) trap.render();
    if (this.portalVortex) this.portalVortex.rotation = this.time * Math.PI * 2 / timing.portal_spin;
    for (const { sprite, originY, halo, collider } of this.powerups) {
      const phase = this.time * Math.PI * 2 / timing.bonus_float + sprite.x * 0.02;
      sprite.y = originY + Math.sin(phase) * 4;
      const tempo = collider.label.includes('time-') ? 1 + Math.sin(phase * 2) * 0.2 : 1;
      halo?.position.set(sprite.x, sprite.y);
      halo?.scale.set(tempo);
      if (halo) halo.alpha = 0.55 + Math.sin(phase) * 0.24;
    }
    for (const { sprite, halo } of this.eggs) {
      const shimmer = (0.5 + 0.5 * Math.sin(this.time * Math.PI * 2 / timing.egg_shimmer + sprite.x)) ** 4;
      sprite.alpha = 0.73 + 0.27 * shimmer;
      if (halo) halo.alpha = 0.12 + 0.65 * shimmer;
    }
  }

  stepHazards(delta: number, members: readonly Clony[], hit: (member: Clony) => void, blast: (x: number, y: number) => void): void {
    for (const trap of this.traps) trap.step(delta, [...members], hit, blast);
  }

  tryCollectEgg(collider: PhysicsCollider): { x: number; y: number } | undefined {
    if (collider.label !== EGG_LABEL) return;
    const index = this.eggs.findIndex((item) => item.collider === collider);
    if (index < 0) return;
    const [item] = this.eggs.splice(index, 1);
    if (!item) return;
    const { x, y } = item.sprite;
    this.removeSensor(item);
    this.eggsCollected += 1;
    return { x, y };
  }

  tryCollectPowerUp(collider: PhysicsCollider): CollectedPowerUp | null {
    if (!collider.label.startsWith(POWERUP_LABEL_PREFIX)) return null;
    const index = this.powerups.findIndex((item) => item.collider === collider);
    if (index < 0) return null;
    const [item] = this.powerups.splice(index, 1);
    if (!item) return null;
    const type = collider.label.slice(POWERUP_LABEL_PREFIX.length) as PowerUpType;
    const { x, y } = item.sprite;
    this.removeSensor(item);
    return { type, x, y };
  }

  /** Коллайдеры удаляются вместе с PhysicsWorld; спрайты — вместе со сценой. */
  destroy(): void {
    this.colliders.length = 0;
    this.powerups.length = 0;
    this.eggs.length = 0;
    this.saws.length = 0;
  }

  private add(collider: PhysicsCollider): PhysicsCollider {
    this.colliders.push(collider);
    return collider;
  }

  private sprite(texture: string, x: number, y: number, layer: 'items' | 'terrain' = 'items'): Sprite {
    const sprite = this.ctx.add(layer, new Sprite(this.ctx.engine.texture(texture)));
    sprite.anchor.set(0.5);
    sprite.position.set(x, y);
    return sprite;
  }

  private removeSensor(item: SensorObject): void {
    this.world.removeCollider(item.collider);
    const index = this.colliders.indexOf(item.collider);
    if (index >= 0) this.colliders.splice(index, 1);
    item.sprite.destroy();
    item.halo?.destroy();
  }

  private createPlatforms(draw: boolean): void {
    const g = draw ? this.ctx.add('terrain', new Graphics()) : null;
    if (g) g.zIndex = -5;
    for (const platform of this.level.platforms) {
      this.add(this.world.addStaticBox(platform.x, platform.y, platform.width, platform.height, {
        label: 'platform',
        friction: 0.6,
        restitution: 0,
        ...TERRAIN_GROUPS,
      }));
      if (!g) continue;
      const left = platform.x - platform.width / 2;
      const top = platform.y - platform.height / 2;
      g.rect(left, top, platform.width, platform.height).fill(this.palette.ground);
      g.rect(left, top, platform.width, 4).fill({ color: this.palette.accent, alpha: 0.12 });
    }
  }

  private createHazards(): void {
    for (const hazard of this.level.hazards) {
      const width = hazard.width ?? 40;
      const height = hazard.height ?? 40;
      const label = `${HAZARD_LABEL_PREFIX}${hazard.type}`;
      if (hazard.type !== 'saw' && (hazard.type !== 'spike' || hazard.warningMs !== undefined)) {
        this.traps.push(new AnimatedHazard(this.ctx, hazard));
        continue;
      }

      if (hazard.type === 'spike') {
        this.add(this.world.addStaticBox(hazard.x, hazard.y, width, height, { label, sensor: true, ...SENSOR_GROUPS }));
        const teeth = 5;
        const spikes = this.ctx.add('items', new Graphics());
        this.spikeRows.push({ art: spikes, y: 0 });
        for (let i = 0; i < teeth; i++) {
          const left = hazard.x - width / 2 + (i * width) / teeth;
          const tip = hazard.x - width / 2 + ((i + 0.5) * width) / teeth;
          const right = hazard.x - width / 2 + ((i + 1) * width) / teeth;
          spikes.poly([left, hazard.y + height / 2, tip, hazard.y - height / 2, right, hazard.y + height / 2]).fill(0x111816);
          spikes.moveTo(left, hazard.y + height / 2).lineTo(tip, hazard.y - height / 2)
            .lineTo(right, hazard.y + height / 2).stroke({ width: 1.5, color: 0xff9576, alpha: 0.74 });
        }
        continue;
      }

      this.add(this.world.addStaticCircle(hazard.x, hazard.y, Math.max(width, height) / 2, {
        label,
        sensor: true,
        ...SENSOR_GROUPS,
      }));
      const sprite = this.sprite(TEXTURES.saw, hazard.x, hazard.y, 'terrain');
      sprite.zIndex = 5;
      sprite.scale.set(Math.max(width, height) / 40);
      const outline = this.ctx.add('items', new Graphics());
      outline.circle(hazard.x, hazard.y, Math.max(width, height) / 2 + 5)
        .stroke({ width: 1.3, color: 0xff956b, alpha: 0.68 });
      this.saws.push(sprite);
    }
  }

  private createPowerUps(): void {
    for (const powerup of this.level.powerups) {
      const collider = this.add(this.world.addStaticCircle(powerup.x, powerup.y, powerup.radius ?? 12, {
        label: `${POWERUP_LABEL_PREFIX}${powerup.type}`,
        sensor: true,
        ...SENSOR_GROUPS,
      }));
      const sprite = this.sprite(TEXTURES.powerup, powerup.x, powerup.y);
      sprite.tint = POWERUP_COLORS[powerup.type];
      if (powerup.radius !== undefined) sprite.scale.set(powerup.radius / 12);
      const halo = this.ctx.add('items', new Graphics());
      halo.zIndex = -1;
      halo.position.set(powerup.x, powerup.y);
      const radius = powerup.radius ?? 12;
      const harmful = ['size-down', 'speed-down', 'time-slow', 'sticky'].includes(powerup.type);
      if (harmful) halo.poly([0, -radius - 5, radius + 5, 0, 0, radius + 5, -radius - 5, 0])
        .stroke({ color: 0xffac7c, width: 1.8 });
      else halo.circle(0, 0, radius + 5).stroke({ color: sprite.tint, width: 1.8 });
      this.powerups.push({ collider, sprite, originY: powerup.y, halo });
    }
  }

  private createEggs(): void {
    for (const egg of this.level.eggs) {
      const collider = this.add(this.world.addStaticCircle(egg.x, egg.y, 12, {
        label: EGG_LABEL,
        sensor: true,
        ...SENSOR_GROUPS,
      }));
      const halo = this.ctx.add('items', new Graphics());
      halo.star(egg.x + 7, egg.y - 7, 4, 6, 1.4).fill(0xffefb5);
      this.eggs.push({ collider, sprite: this.sprite(TEXTURES.egg, egg.x, egg.y), originY: egg.y, halo });
    }
  }

  private createPortal(): void {
    const { x, y } = this.level.portal;
    this.add(this.world.addStaticBox(x, y, 44, 60, { label: PORTAL_LABEL, sensor: true, ...SENSOR_GROUPS }));
    this.sprite(TEXTURES.portal, x, y);
    this.portalVortex = this.ctx.add('items', new Graphics());
    this.portalVortex.position.set(x, y);
    for (let i = 0; i < 3; i++) {
      const angle = i * Math.PI * 2 / 3;
      this.portalVortex.moveTo(5 * Math.cos(angle), 5 * Math.sin(angle))
        .quadraticCurveTo(22 * Math.cos(angle + 1), 22 * Math.sin(angle + 1),
          29 * Math.cos(angle + 0.35), 29 * Math.sin(angle + 0.35))
        .stroke({ width: 2, color: 0xaeccff, alpha: 0.85 });
    }
  }
}
