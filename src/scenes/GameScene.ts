import Phaser from 'phaser';
import { getPalette, type Palette } from '../art/palette';
import { TEXTURES } from '../art/textures';
import { FlapController } from '../core/FlapController';
import { CloneGroup } from '../entities/CloneGroup';
import type { Clony } from '../entities/Clony';
import { VIEW_HEIGHT, VIEW_WIDTH } from '../game/constants';
import { HAZARD_LABEL_PREFIX, isHazardLabel } from '../gameplay/hazards';
import { EGG_LABEL } from '../gameplay/objectives';
import { PORTAL_LABEL } from '../gameplay/portals';
import { POWERUP_COLORS, POWERUP_LABEL_PREFIX } from '../gameplay/powerups';
import { loadLevel } from '../levels/loader';
import type { Level, PowerUpType } from '../levels/schema';

type MatterBody = NonNullable<Phaser.Physics.Matter.Image['body']>;
type LabeledBody = MatterBody & { label: string };

interface CollisionPair {
  bodyA: LabeledBody;
  bodyB: LabeledBody;
}

interface CollisionEvent {
  pairs: CollisionPair[];
}

interface SensorObject {
  body: MatterBody;
  image: Phaser.GameObjects.Image;
}

const LEVEL_ID = 'level-01';

export class GameScene extends Phaser.Scene {
  private level!: Level;
  private group!: CloneGroup;
  private flap!: FlapController;
  private readonly powerupObjects: SensorObject[] = [];
  private readonly eggObjects: SensorObject[] = [];
  private eggs = 0;
  private finished = false;
  private respawning = false;

  constructor() {
    super('Game');
  }

  create(): void {
    this.finished = false;
    this.respawning = false;
    this.eggs = 0;
    this.powerupObjects.length = 0;
    this.eggObjects.length = 0;

    this.level = loadLevel(LEVEL_ID);
    const palette = getPalette(this.level.theme);

    this.cameras.main.setBackgroundColor(palette.sky);
    this.matter.world.setBounds(0, 0, this.level.width, this.level.height);
    this.drawParallax(palette);
    this.drawPlatforms(palette);
    this.createHazards();
    this.createPowerUps();
    this.createEggs();
    this.createPortal();

    this.group = new CloneGroup(this, this.level.spawn.x, this.level.spawn.y);
    this.flap = new FlapController(this);
    this.flap.onFlap = () => this.group.flap();

    this.cameras.main.setBounds(0, 0, this.level.width, this.level.height);
    const leader = this.group.first;
    if (leader) {
      this.cameras.main.startFollow(leader.image, true, 0.12, 0.12, VIEW_WIDTH * 0.15, 0);
    }

    this.matter.world.on('collisionstart', this.handleCollision, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, this.detach, this);
    this.emitHud();
    this.time.delayedCall(0, () => this.emitHud());
  }

  update(): void {
    if (this.finished) return;

    this.group.update(this.flap.isHolding);

    const leader = this.group.first;
    if (leader && leader.image.y > this.level.height + 120) {
      this.kill(leader);
    }
    if (!this.group.first && !this.respawning) {
      this.respawning = true;
      this.time.delayedCall(400, () => this.scene.restart());
    }
  }

  private drawParallax(palette: Palette): void {
    const far = this.add.graphics().setScrollFactor(0.15).setDepth(-30);
    far.fillStyle(palette.far, 0.5);
    for (let x = 0; x < this.level.width + VIEW_WIDTH; x += 320) {
      far.fillEllipse(x, 430, 420, 260);
    }

    const mid = this.add.graphics().setScrollFactor(0.35).setDepth(-20);
    mid.fillStyle(palette.mid, 0.65);
    for (let x = 0; x < this.level.width + VIEW_WIDTH; x += 220) {
      mid.fillTriangle(x, 500, x + 130, 300, x + 260, 500);
    }

    const near = this.add.graphics().setScrollFactor(0.6).setDepth(-10);
    near.fillStyle(palette.near, 0.85);
    for (let x = 0; x < this.level.width + VIEW_WIDTH; x += 180) {
      near.fillRect(x + 60, 430, 18, 110);
      near.fillEllipse(x + 69, 420, 90, 70);
    }
  }

  private drawPlatforms(palette: Palette): void {
    for (const platform of this.level.platforms) {
      this.matter.add.rectangle(platform.x, platform.y, platform.width, platform.height, {
        isStatic: true,
        label: 'platform',
        friction: 0.6,
        restitution: 0,
      });

      const g = this.add.graphics().setDepth(-5);
      g.fillStyle(palette.ground, 1);
      g.fillRect(
        platform.x - platform.width / 2,
        platform.y - platform.height / 2,
        platform.width,
        platform.height,
      );
      g.fillStyle(palette.accent, 0.12);
      g.fillRect(platform.x - platform.width / 2, platform.y - platform.height / 2, platform.width, 4);
    }
  }

  private createHazards(): void {
    for (const hazard of this.level.hazards) {
      const width = hazard.width ?? 40;
      const height = hazard.height ?? 40;
      const label = `${HAZARD_LABEL_PREFIX}${hazard.type}`;

      if (hazard.type === 'spike') {
        this.matter.add.rectangle(hazard.x, hazard.y, width, height, {
          isStatic: true,
          isSensor: true,
          label,
        });
        const g = this.add.graphics().setDepth(5);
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

      this.matter.add.circle(hazard.x, hazard.y, Math.max(width, height) / 2, {
        isStatic: true,
        isSensor: true,
        label,
      });

      const texture = hazard.type === 'saw' ? TEXTURES.saw : TEXTURES.mine;
      const image = this.add.image(hazard.x, hazard.y, texture).setDepth(5);
      if (hazard.type === 'saw') {
        this.tweens.add({ targets: image, angle: 360, duration: 2000, repeat: -1 });
      }
    }
  }

  private createPowerUps(): void {
    for (const powerup of this.level.powerups) {
      const body = this.matter.add.circle(powerup.x, powerup.y, 12, {
        isStatic: true,
        isSensor: true,
        label: `${POWERUP_LABEL_PREFIX}${powerup.type}`,
      });
      const image = this.add
        .image(powerup.x, powerup.y, TEXTURES.powerup)
        .setTint(POWERUP_COLORS[powerup.type])
        .setDepth(4);
      this.powerupObjects.push({ body, image });
    }
  }

  private createEggs(): void {
    for (const egg of this.level.eggs) {
      const body = this.matter.add.circle(egg.x, egg.y, 12, {
        isStatic: true,
        isSensor: true,
        label: EGG_LABEL,
      });
      const image = this.add.image(egg.x, egg.y, TEXTURES.egg).setDepth(4);
      this.eggObjects.push({ body, image });
    }
  }

  private createPortal(): void {
    this.matter.add.rectangle(this.level.portal.x, this.level.portal.y, 44, 60, {
      isStatic: true,
      isSensor: true,
      label: PORTAL_LABEL,
    });
    this.add.image(this.level.portal.x, this.level.portal.y, TEXTURES.portal).setDepth(4);
  }

  private handleCollision(event: CollisionEvent): void {
    if (this.finished) return;

    for (const pair of event.pairs) {
      const labels = [pair.bodyA.label, pair.bodyB.label];
      if (!labels.includes('clony')) continue;
      const other = labels.find((label) => label !== 'clony');
      if (!other) continue;

      if (isHazardLabel(other)) {
        const member = this.memberFromPair(pair);
        if (member) this.kill(member);
      } else if (other === PORTAL_LABEL) {
        this.finish();
      } else if (other === EGG_LABEL) {
        this.collectEgg(pair);
      } else if (other.startsWith(POWERUP_LABEL_PREFIX)) {
        this.collectPowerUp(pair, other.slice(POWERUP_LABEL_PREFIX.length) as PowerUpType);
      }
    }
  }

  private memberFromPair(pair: CollisionPair): Clony | undefined {
    return this.group.all.find(
      (member) => member.image.body === pair.bodyA || member.image.body === pair.bodyB,
    );
  }

  private collectEgg(pair: CollisionPair): void {
    const index = this.eggObjects.findIndex(
      (item) => item.body === pair.bodyA || item.body === pair.bodyB,
    );
    if (index < 0) return;
    const [item] = this.eggObjects.splice(index, 1);
    this.matter.world.remove(item.body);
    item.image.destroy();
    this.eggs += 1;
    this.emitHud();
  }

  private collectPowerUp(pair: CollisionPair, type: PowerUpType): void {
    const index = this.powerupObjects.findIndex(
      (item) => item.body === pair.bodyA || item.body === pair.bodyB,
    );
    if (index < 0) return;
    const [item] = this.powerupObjects.splice(index, 1);
    this.matter.world.remove(item.body);
    item.image.destroy();
    this.group.apply(type);
    this.emitHud();
  }

  private kill(member: Clony): void {
    this.group.kill(member);
    this.cameras.main.shake(120, 0.004);
    this.emitHud();
  }

  private finish(): void {
    if (this.finished) return;
    this.finished = true;
    const view = this.cameras.main.worldView;
    this.add
      .text(view.centerX, view.centerY, 'УРОВЕНЬ ПРОЙДЕН', {
        fontFamily: 'Arial, sans-serif',
        fontSize: '32px',
        color: '#0b100f',
      })
      .setOrigin(0.5)
      .setScrollFactor(0)
      .setDepth(100);
    this.time.delayedCall(1400, () => this.scene.restart());
  }

  private emitHud(): void {
    this.game.events.emit('hud:update', {
      title: `${this.level.name} · ${this.level.theme}`,
      clones: this.group.size,
      eggs: this.eggs,
      deaths: this.group.deaths,
    });
  }

  private detach(): void {
    this.matter.world.off('collisionstart', this.handleCollision, this);
    this.flap.destroy();
  }
}
