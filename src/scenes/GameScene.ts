import Phaser from 'phaser';
import { GardenPresentation } from '../art/GardenPresentation';
import { GARDEN_MODE } from '../art/gardenMode';
import { getPalette, type Palette } from '../art/palette';
import { CameraRig } from '../core/CameraRig';
import { pairHasLabel, otherLabel, type CollisionEvent, type CollisionPair } from '../core/Collision';
import { DebugOverlay } from '../core/DebugOverlay';
import { getBus } from '../core/Events';
import { FlapController } from '../core/FlapController';
import { LevelRuntime } from '../core/LevelRuntime';
import { PerformanceMonitor } from '../core/PerformanceMonitor';
import { PhaseMachine, type GamePhase } from '../core/PhaseMachine';
import { PhysicsClock, FIXED_STEP_MS } from '../core/PhysicsClock';
import { ReplayRecorder } from '../core/Replay';
import { CloneGroup } from '../entities/CloneGroup';
import type { Clony } from '../entities/Clony';
import { VIEW_WIDTH } from '../game/constants';
import { isHazardLabel } from '../gameplay/hazards';
import { PORTAL_LABEL } from '../gameplay/portals';
import { POWERUP_COLORS, POWERUP_LABEL_PREFIX } from '../gameplay/powerups';
import { loadLevel } from '../levels/loader';
import type { Level } from '../levels/schema';

const LEVEL_ID = 'level-01';
const PORTAL_ARRIVAL_MS = 850;

export class GameScene extends Phaser.Scene {
  private level!: Level;
  private levelRuntime!: LevelRuntime;
  private group!: CloneGroup;
  private flap!: FlapController;
  private cameraRig!: CameraRig;
  private debug!: DebugOverlay;
  private recorder!: ReplayRecorder;
  private readonly physicsClock = new PhysicsClock();
  private readonly perf = new PerformanceMonitor();
  private phase!: PhaseMachine<GamePhase>;
  private physicsSteps = 0;
  private garden?: GardenPresentation;
  private finale?: { started: number; glow: Phaser.GameObjects.Graphics };

  constructor() {
    super('Game');
  }

  create(): void {
    this.phase = new PhaseMachine<GamePhase>('playing', (next, previous) => {
      getBus(this).emit('phase:changed', { phase: next, previous });
    });
    this.physicsClock.reset();
    this.perf.reset();
    this.physicsSteps = 0;
    this.finale = undefined;

    this.level = loadLevel(LEVEL_ID);
    const classic = getPalette(this.level.theme);
    const backdrop = GARDEN_MODE ? document.querySelector<HTMLCanvasElement>('#atmosphere') : null;
    const glass = GARDEN_MODE ? document.querySelector<HTMLCanvasElement>('#glass-overlay') : null;
    const canvas = backdrop && glass ? backdrop : null;
    const palette = canvas ? { ...classic, ground: 0x141123, accent: 0xcdaedb } : classic;
    this.cameras.main.setBackgroundColor(canvas ? 'rgba(0,0,0,0)' : palette.sky);
    this.setEnding(false);

    this.levelRuntime = new LevelRuntime(this, this.level, palette);
    this.cameraRig = new CameraRig(this, this.level.width, this.level.height);
    this.debug = new DebugOverlay(this);
    if (canvas && glass) this.garden = new GardenPresentation(this, canvas, glass, this.level);
    else this.drawParallax(palette);

    this.group = new CloneGroup(this, this.level.spawn.x, this.level.spawn.y, Boolean(this.garden));
    this.flap = new FlapController(this);
    this.recorder = new ReplayRecorder(() => this.time.now);
    this.flap.onFlap = () => {
      this.recorder.record('down');
      this.group.flap();
    };
    this.flap.onHoldEnd = () => this.recorder.record('up');

    this.cameraRig.followCentroid(this.group.centroidX, this.group.centroidY);

    this.matter.world.on('collisionstart', this.handleCollision, this);
    if (this.garden) this.input.keyboard?.on('keydown-R', this.restartGarden, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, this.detach, this);
    this.emitHud();
    this.time.delayedCall(0, () => this.emitHud());
  }

  update(_time: number, delta: number): void {
    this.physicsSteps = 0;

    if (this.phase.is('playing')) {
      const leader = this.group.first;
      if (leader) this.cameraRig.update(leader.velocityX, this.group.spread);

      const startedAt = performance.now();
      this.physicsClock.step(delta, () => {
        if (!this.phase.is('playing')) return;
        this.group.update(this.flap.isHolding);
        this.matter.world.step(FIXED_STEP_MS);
        for (const member of this.group.all) member.constrainCeiling(Boolean(this.garden));
        this.physicsSteps += 1;
      });
      this.perf.sample(performance.now() - startedAt, delta);

      const currentLeader = this.group.first;
      if (currentLeader && currentLeader.y > this.level.height + 120) {
        this.kill(currentLeader);
      }
      if (this.group.size === 0 && this.phase.set('dying')) {
        this.flap.setEnabled(false);
        this.time.delayedCall(540, () => this.scene.restart());
      }
    }

    let renderX = 0;
    let renderY = 0;
    for (const member of this.group.all) {
      if (!this.finale) member.render(this.physicsClock.interpolation, delta);
      renderX += member.pose.x;
      renderY += member.pose.y;
    }
    if (this.finale) {
      this.updateFinale(this.finale);
    } else if (this.group.size) {
      this.cameraRig.followCentroid(renderX / this.group.size, renderY / this.group.size);
    }
    this.garden?.update(this.group.all, delta, this.phase.is('playing'));

    this.debug.update({
      phase: this.phase.phase,
      fps: this.game.loop.actualFps,
      frameMs: this.perf.lastFrameMs,
      physicsMs: this.perf.lastPhysicsMs,
      steps: this.physicsSteps,
      inputEvents: this.recorder.count,
      clones: this.group.size,
      pooled: this.group.pooledCount,
      bodies: this.matter.world.getAllBodies().length,
      zoom: this.cameras.main.zoom,
      offsetX: this.cameras.main.followOffset.x,
      states: this.activeStates(),
    });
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

  private handleCollision(event: CollisionEvent): void {
    if (!this.phase.is('playing')) return;

    for (const pair of event.pairs) {
      if (!pairHasLabel(pair, 'clony')) continue;
      const other = otherLabel(pair, 'clony');
      if (!other) continue;

      if (isHazardLabel(other)) {
        const member = this.memberFromPair(pair);
        if (member) this.kill(member);
      } else if (other === 'platform' && Math.abs(pair.collision.normal.y) > 0.7) {
        const member = this.memberFromPair(pair);
        if (!member) continue;
        const platform = pair.bodyA === member.body ? pair.bodyB : pair.bodyA;
        const direction = Math.sign(platform.position.y - member.y);
        member.impact(direction, member.incomingY * direction);
      } else if (other === PORTAL_LABEL) {
        this.finish();
        return;
      } else if (this.levelRuntime.tryCollectEgg(pair)) {
        this.emitHud();
      } else if (other.startsWith(POWERUP_LABEL_PREFIX)) {
        const collected = this.levelRuntime.tryCollectPowerUp(pair, other);
        if (!collected) continue;
        this.group.apply(collected.type);
        const { type, x, y } = collected;
        if (type === 'duplicate' || type === 'super-clone' || type === 'size-up' || type === 'size-down') {
          const ring = this.add.graphics({ x, y }).setDepth(8);
          ring.lineStyle(2, POWERUP_COLORS[type], 0.9).strokeCircle(0, 0, 17);
          ring.lineStyle(1, 0xf6e6ff, 0.55).strokeCircle(0, 0, 23);
          const shrinking = type === 'size-down';
          ring.setScale(shrinking ? 1.65 : 0.55);
          this.tweens.add({
            targets: ring,
            scale: shrinking ? 0.32 : 2.45,
            alpha: 0,
            ease: 'Sine.Out',
            duration: 420,
            onComplete: () => ring.destroy(),
          });
        }
        getBus(this).emit('powerup:collected', collected);
        this.emitHud();
      }
    }
  }

  private memberFromPair(pair: CollisionPair): Clony | undefined {
    return this.group.all.find(
      (member) => member.body === pair.bodyA || member.body === pair.bodyB,
    );
  }

  private kill(member: Clony): void {
    if (!this.phase.is('playing')) return;
    const x = member.x;
    const y = member.y;
    if (this.garden) {
      this.garden.burst(member);
    } else {
      const { sprite } = member;
      const echo = this.add.image(x, y, sprite.texture.key).setDepth(10)
        .setScale(sprite.scaleX, sprite.scaleY).setRotation(sprite.rotation).setTint(0xf4c6ff);
      this.tweens.chain({
        targets: echo,
        tweens: [
          { scaleX: sprite.scaleX * 1.28, scaleY: sprite.scaleY * 0.78, duration: 85, ease: 'Sine.Out' },
          { scaleX: 0.1, scaleY: 0.1, alpha: 0, angle: echo.angle + 65, y: y - 18, duration: 300, ease: 'Quad.Out' },
        ],
        onComplete: () => echo.destroy(),
      });
    }
    this.group.kill(member);
    this.cameraRig.shake(95, 0.0015);
    getBus(this).emit('clone:died', { x, y });
    this.emitHud();
  }

  private finish(): void {
    if (!this.phase.set('complete')) return;
    this.flap.setEnabled(false);
    getBus(this).emit('level:complete', {
      levelId: this.level.id,
      eggs: this.levelRuntime.eggsCollected,
      deaths: this.group.deaths,
    });

    const { x, y } = this.level.portal;
    this.finale = {
      started: this.time.now,
      glow: this.add.graphics({ x, y }).setDepth(9).setBlendMode(Phaser.BlendModes.ADD),
    };
    this.cameraRig.followCentroid(x, y);
    this.time.delayedCall(PORTAL_ARRIVAL_MS, () => this.setEnding(true));
    this.time.delayedCall(2400, () => this.scene.restart());
  }

  private updateFinale({ started, glow }: NonNullable<GameScene['finale']>): void {
    const elapsed = this.time.now - started;
    const { x, y } = this.level.portal;
    this.group.all.forEach((member, index) => {
      const delay = Math.min(index * 28, 230);
      member.arriveAt(x, y, Phaser.Math.Clamp((elapsed - delay) / (PORTAL_ARRIVAL_MS - delay), 0, 1), index);
    });

    const charge = Phaser.Math.Clamp(elapsed / PORTAL_ARRIVAL_MS, 0, 1);
    const release = Phaser.Math.Clamp((elapsed - PORTAL_ARRIVAL_MS) / 990, 0, 1);
    const flash = (1 - release) ** 3;
    const halo = 30 + 87 * Phaser.Math.Easing.Cubic.Out(release);
    glow.clear();
    glow.fillStyle(0xc396ff, 0.09 * charge * flash).fillCircle(0, 0, halo);
    glow.fillStyle(0xf4deff, 0.5 * charge ** 3 * flash).fillCircle(0, 0, 6 + 12 * charge);
    glow.lineStyle(2, 0xe9c5ff, 0.85 * charge * flash).strokeCircle(0, 0, halo);
    glow.lineStyle(1, 0x9fe5ff, 0.6 * charge * flash).strokeCircle(0, 0, halo * 0.73);
    for (let i = 0; i < 14; i++) {
      const angle = i * Math.PI * 2 / 14 + charge * 1.2;
      const radius = halo * (0.72 + (i % 4) * 0.12);
      glow.fillStyle(i % 2 ? 0xf0d4ff : 0x9fe5ff, charge * flash)
        .fillCircle(Math.cos(angle) * radius, Math.sin(angle) * radius, 1.2 + i % 3 * 0.6);
    }
  }

  private setEnding(visible: boolean): void {
    const ending = document.querySelector<HTMLElement>('#ending');
    if (!ending) return;
    ending.dataset.visible = String(visible);
    ending.textContent = visible ? (this.garden ? 'Сигнал принят' : 'Уровень пройден') : '';
  }

  private activeStates(): string[] {
    const state = this.group.state;
    const result: string[] = [];
    if (state.sticky) result.push('sticky');
    if (state.bouncy) result.push('bouncy');
    if (state.size !== 1) result.push(`size ${state.size.toFixed(2)}`);
    if (state.speed !== 1) result.push(`speed ${state.speed.toFixed(2)}`);
    if (state.timeScale !== 1) result.push(`time ${state.timeScale.toFixed(1)}`);
    if (state.roll !== 0) result.push(state.roll > 0 ? 'roll cw' : 'roll ccw');
    return result;
  }

  private emitHud(): void {
    getBus(this).emit('hud:update', {
      title: `${this.level.name} · ${this.level.theme}`,
      clones: this.group.size,
      eggs: this.levelRuntime.eggsCollected,
      eggsTotal: this.levelRuntime.eggsTotal,
      deaths: this.group.deaths,
      states: this.activeStates(),
    });
    getBus(this).emit('group:changed', { size: this.group.size });
  }

  private restartGarden(event: KeyboardEvent): void {
    if (!event.repeat) this.scene.restart();
  }

  private detach(): void {
    this.input.keyboard?.off('keydown-R', this.restartGarden, this);
    this.matter.world?.off('collisionstart', this.handleCollision, this);
    this.garden?.destroy();
    this.garden = undefined;
    this.flap.destroy();
    this.group.destroy();
    this.levelRuntime.destroy();
  }
}
