import Phaser from 'phaser';
import type { Palette } from '../art/palette';
import { TEXTURES } from '../art/textures';
import { CATEGORY_SENSOR, CATEGORY_TERRAIN } from '../entities/Clony';
import { HAZARD_LABEL_PREFIX } from '../gameplay/hazards';
import { EGG_LABEL } from '../gameplay/objectives';
import { PORTAL_LABEL } from '../gameplay/portals';
import { POWERUP_COLORS, POWERUP_LABEL_PREFIX } from '../gameplay/powerups';
import type { Level, PowerUpType } from '../levels/schema';
import { eclipseTerrain, terrainVertices } from '../levels/eclipseCollision';
import { pairHasLabel, type CollisionPair, type LabeledBody, type MatterBody } from './Collision';

interface SensorObject {
  body: LabeledBody;
  image: Phaser.GameObjects.Image;
}

export interface CollectedPowerUp {
  type: PowerUpType;
  x: number;
  y: number;
}

const SENSOR_FILTER = { category: CATEGORY_SENSOR, mask: 0x0002 };
const TERRAIN_FILTER = { category: CATEGORY_TERRAIN, mask: 0x0002 };

/**
 * Всё, что относится к конкретному уровню: тело рельефа, сенсоры и их визуал.
 * GameScene остаётся оркестратором и не знает, как устроен уровень.
 */
export class LevelRuntime {
  eggsCollected = 0;

  private readonly bodies: MatterBody[] = [];
  private readonly powerups: SensorObject[] = [];
  private readonly eggs: SensorObject[] = [];
  private readonly created: Phaser.GameObjects.GameObject[] = [];

  constructor(
    private readonly scene: Phaser.Scene,
    readonly level: Level,
    private readonly palette: Palette,
    private readonly renderStockTerrain = true,
  ) {
    this.scene.matter.world.setBounds(0, 0, level.width, level.height);
    this.drawPlatforms();
    this.createHazards();
    this.createPowerUps();
    this.createEggs();
    this.createPortal();
  }

  get eggsTotal(): number {
    return this.level.eggs.length;
  }

  tryCollectEgg(pair: CollisionPair): boolean {
    if (!pairHasLabel(pair, EGG_LABEL)) return false;
    const index = this.eggs.findIndex(
      (item) => item.body === pair.bodyA || item.body === pair.bodyB,
    );
    if (index < 0) return false;

    const [item] = this.eggs.splice(index, 1);
    this.removeSensor(item);
    this.eggsCollected += 1;
    return true;
  }

  tryCollectPowerUp(pair: CollisionPair, label: string): CollectedPowerUp | null {
    if (!label.startsWith(POWERUP_LABEL_PREFIX)) return null;
    const index = this.powerups.findIndex(
      (item) => item.body.label === label
        && (item.body === pair.bodyA || item.body === pair.bodyB),
    );
    if (index < 0) return null;

    const [item] = this.powerups.splice(index, 1);
    const type = label.slice(POWERUP_LABEL_PREFIX.length) as PowerUpType;
    const x = item.image.x;
    const y = item.image.y;
    this.removeSensor(item);
    return { type, x, y };
  }

  destroy(): void {
    const world = this.scene.matter.world;
    if (world) this.bodies.forEach((body) => world.remove(body));
    this.bodies.length = 0;
    this.powerups.length = 0;
    this.eggs.length = 0;
    this.created.forEach((object) => object.destroy());
    this.created.length = 0;
  }

  private track<T extends Phaser.GameObjects.GameObject>(object: T): T {
    this.created.push(object);
    return object;
  }

  private addBody(body: MatterBody): void {
    this.bodies.push(body);
  }

  private removeSensor(item: SensorObject): void {
    this.scene.matter.world.remove(item.body);
    const index = this.bodies.indexOf(item.body);
    if (index >= 0) this.bodies.splice(index, 1);
    item.image.destroy();
  }

  private drawPlatforms(): void {
    const mesh = eclipseTerrain(this.level.id);
    if (mesh) {
      this.drawContourTerrain(mesh);
      return;
    }
    for (const platform of this.level.platforms) {
      this.addBody(
        this.scene.matter.add.rectangle(platform.x, platform.y, platform.width, platform.height, {
          isStatic: true,
          label: 'platform',
          friction: 0.6,
          restitution: 0,
          collisionFilter: TERRAIN_FILTER,
        }),
      );

      if (!this.renderStockTerrain) continue;
      const g = this.track(this.scene.add.graphics().setDepth(-5));
      g.fillStyle(this.palette.ground, 1);
      g.fillRect(
        platform.x - platform.width / 2,
        platform.y - platform.height / 2,
        platform.width,
        platform.height,
      );
      g.fillStyle(this.palette.accent, 0.12);
      g.fillRect(platform.x - platform.width / 2, platform.y - platform.height / 2, platform.width, 4);
    }
  }

  private drawContourTerrain(mesh: NonNullable<ReturnType<typeof eclipseTerrain>>): void {
    const physics = this.scene.matter;
    const style = {
      label: 'platform', friction: 0.6, restitution: 0,
      collisionFilter: { ...TERRAIN_FILTER, group: 0 },
    };
    const graphic = this.renderStockTerrain
      ? this.track(this.scene.add.graphics().setDepth(-5)) : undefined;
    graphic?.fillStyle(this.palette.ground, 1);
    // Keep compound bounds local to the camera. Each part uses world-space
    // vertices from the artist mask; transparent intervals never get a hull.
    for (const chunk of mesh) {
      const parts = chunk.quads.map(q => {
        const points = terrainVertices(q);
        graphic?.fillPoints(points, true);
        return physics.body.create({ ...style, vertices: points });
      });
      if (!parts.length) continue;
      physics.bodies.flagCoincidentParts(parts);
      const body = parts.length === 1 ? parts[0] : physics.body.create({ ...style, parts });
      physics.body.setStatic(body, true);
      physics.world.add(body);
      this.addBody(body);
    }
  }

  private createHazards(): void {
    for (const hazard of this.level.hazards) {
      const width = hazard.width ?? 40;
      const height = hazard.height ?? 40;
      const label = `${HAZARD_LABEL_PREFIX}${hazard.type}`;

      if (hazard.type === 'spike') {
        this.addBody(
          this.scene.matter.add.rectangle(hazard.x, hazard.y, width, height, {
            isStatic: true,
            isSensor: true,
            label,
            collisionFilter: SENSOR_FILTER,
          }),
        );
        const g = this.track(this.scene.add.graphics().setDepth(5));
        g.fillStyle(0x111816, 1);
        const teeth = 5;
        for (let i = 0; i < teeth; i++) {
          const left = hazard.x - width / 2 + (i * width) / teeth;
          const tip = hazard.x - width / 2 + ((i + 0.5) * width) / teeth;
          const right = hazard.x - width / 2 + ((i + 1) * width) / teeth;
          g.fillTriangle(left, hazard.y + height / 2, tip, hazard.y - height / 2, right, hazard.y + height / 2);
        }
        continue;
      }

      this.addBody(
        this.scene.matter.add.circle(hazard.x, hazard.y, Math.max(width, height) / 2, {
          isStatic: true,
          isSensor: true,
          label,
          collisionFilter: SENSOR_FILTER,
        }),
      );

      const texture = hazard.type === 'saw' ? TEXTURES.saw : TEXTURES.mine;
      const image = this.track(this.scene.add.image(hazard.x, hazard.y, texture).setDepth(5));
      if (hazard.type === 'saw') {
        this.scene.tweens.add({ targets: image, angle: 360, duration: 2000, repeat: -1 });
      }
    }
  }

  private createPowerUps(): void {
    for (const powerup of this.level.powerups) {
      const body = this.scene.matter.add.circle(powerup.x, powerup.y, 12, {
        isStatic: true,
        isSensor: true,
        label: `${POWERUP_LABEL_PREFIX}${powerup.type}`,
        collisionFilter: SENSOR_FILTER,
      }) as LabeledBody;
      this.addBody(body);
      const image = this.track(
        this.scene.add
          .image(powerup.x, powerup.y, TEXTURES.powerup)
          .setTint(POWERUP_COLORS[powerup.type])
          .setDepth(4),
      );
      this.powerups.push({ body, image });
    }
  }

  private createEggs(): void {
    for (const egg of this.level.eggs) {
      const body = this.scene.matter.add.circle(egg.x, egg.y, 12, {
        isStatic: true,
        isSensor: true,
        label: EGG_LABEL,
        collisionFilter: SENSOR_FILTER,
      }) as LabeledBody;
      this.addBody(body);
      const image = this.track(this.scene.add.image(egg.x, egg.y, TEXTURES.egg).setDepth(4));
      this.eggs.push({ body, image });
    }
  }

  private createPortal(): void {
    this.addBody(
      this.scene.matter.add.rectangle(this.level.portal.x, this.level.portal.y,
        this.level.portal.width ?? 44, this.level.portal.height ?? 60, {
        isStatic: true,
        isSensor: true,
        label: PORTAL_LABEL,
        collisionFilter: SENSOR_FILTER,
      }),
    );
    if (this.renderStockTerrain) {
      const portal = this.track(this.scene.add.image(this.level.portal.x, this.level.portal.y, TEXTURES.portal).setDepth(4));
      if (this.level.portal.width && this.level.portal.height) {
        portal.setDisplaySize(this.level.portal.width, this.level.portal.height);
      }
    }
  }
}
