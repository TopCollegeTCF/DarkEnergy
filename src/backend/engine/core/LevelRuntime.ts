import { Graphics, Sprite } from 'pixi.js';
import type { Palette } from '../../../game/animations/palette';
import { TEXTURES } from '../../../game/animations/textures';
import { HAZARD_LABEL_PREFIX } from '../gameplay/hazards';
import { EGG_LABEL } from '../gameplay/objectives';
import { PORTAL_LABEL } from '../gameplay/portals';
import { POWERUP_COLORS, POWERUP_LABEL_PREFIX } from '../gameplay/powerups';
import type { Level, PowerUpType } from '../../../game/levels/schema';
import { SENSOR_GROUPS, TERRAIN_GROUPS } from './Collision';
import type { PhysicsCollider, PhysicsWorld } from './physics/PhysicsWorld';
import type { SceneContext } from './scene/Scene';

interface SensorObject {
  collider: PhysicsCollider;
  sprite: Sprite;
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
  private readonly collectedEggs = new Set<string>();

  get eggsCollected(): number { return this.collectedEggs.size; }
  get collectedEggIds(): readonly string[] { return [...this.collectedEggs]; }

  private readonly colliders: PhysicsCollider[] = [];
  private readonly powerups: SensorObject[] = [];
  private readonly eggs: (SensorObject & { id: string })[] = [];
  private readonly saws: Sprite[] = [];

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
    const turn = (Math.PI * 2 * deltaMs) / 2000;
    for (const saw of this.saws) saw.rotation += turn;
  }

  tryCollectEgg(collider: PhysicsCollider): boolean {
    if (collider.label !== EGG_LABEL) return false;
    const index = this.eggs.findIndex((item) => item.collider === collider);
    if (index < 0) return false;
    const [item] = this.eggs.splice(index, 1);
    if (!item) return false;
    this.removeSensor(item);
    this.collectedEggs.add(item.id);
    return true;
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
    this.collectedEggs.clear();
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
    const spikes = this.ctx.add('terrain', new Graphics());
    spikes.zIndex = 5;
    for (const hazard of this.level.hazards) {
      const width = hazard.width ?? 40;
      const height = hazard.height ?? 40;
      const label = `${HAZARD_LABEL_PREFIX}${hazard.type}`;

      if (hazard.type === 'spike') {
        this.add(this.world.addStaticBox(hazard.x, hazard.y, width, height, { label, sensor: true, ...SENSOR_GROUPS }));
        const teeth = 5;
        for (let i = 0; i < teeth; i++) {
          const left = hazard.x - width / 2 + (i * width) / teeth;
          const tip = hazard.x - width / 2 + ((i + 0.5) * width) / teeth;
          const right = hazard.x - width / 2 + ((i + 1) * width) / teeth;
          spikes.poly([left, hazard.y + height / 2, tip, hazard.y - height / 2, right, hazard.y + height / 2]).fill(0x111816);
        }
        continue;
      }

      this.add(this.world.addStaticCircle(hazard.x, hazard.y, Math.max(width, height) / 2, {
        label,
        sensor: true,
        ...SENSOR_GROUPS,
      }));
      const sprite = this.sprite(hazard.type === 'saw' ? TEXTURES.saw : TEXTURES.mine, hazard.x, hazard.y, 'terrain');
      sprite.zIndex = 5;
      if (hazard.type === 'saw') this.saws.push(sprite);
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
      this.powerups.push({ collider, sprite });
    }
  }

  private createEggs(): void {
    for (const egg of this.level.eggs) {
      const collider = this.add(this.world.addStaticCircle(egg.x, egg.y, 12, {
        label: EGG_LABEL,
        sensor: true,
        ...SENSOR_GROUPS,
      }));
      this.eggs.push({ id: egg.id, collider, sprite: this.sprite(TEXTURES.egg, egg.x, egg.y) });
    }
  }

  private createPortal(): void {
    const { x, y } = this.level.portal;
    this.add(this.world.addStaticBox(x, y, 44, 60, { label: PORTAL_LABEL, sensor: true, ...SENSOR_GROUPS }));
    this.sprite(TEXTURES.portal, x, y);
  }
}
