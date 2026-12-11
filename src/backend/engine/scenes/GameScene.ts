import Phaser from 'phaser';
import { getPalette, type Palette } from '../../../game/animations/palette';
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
import { VIEW_WIDTH } from '../../../app/constants';
import { isHazardLabel } from '../gameplay/hazards';
import { PORTAL_LABEL } from '../gameplay/portals';
import { POWERUP_LABEL_PREFIX } from '../gameplay/powerups';
import { loadLevel } from '../../../game/levels/loader';
import type { Level } from '../../../game/levels/schema';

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
  private elapsedMs = 0;
  private showedHold = false;

  constructor() {
    super('Game');
  }

  create(data: { levelId?: string }): void {
    this.phase = new PhaseMachine<GamePhase>('playing', (next, previous) => {
      getBus(this).emit('phase:changed', { phase: next, previous });
    });
    this.physicsClock.reset();
    this.perf.reset();
    this.physicsSteps = 0;

    this.elapsedMs = 0;
    this.showedHold = false;
    this.level = loadLevel(data.levelId ?? 'level-01');
    const palette = getPalette(this.level.theme);
    this.cameras.main.setBackgroundColor(palette.sky);

    this.levelRuntime = new LevelRuntime(this, this.level, palette);
    this.cameraRig = new CameraRig(this, this.level.width, this.level.height);
    this.debug = new DebugOverlay(this);
    this.drawParallax(palette);

    this.group = new CloneGroup(this, this.level.spawn.x, this.level.spawn.y);
    this.flap = new FlapController(this);
    this.recorder = new ReplayRecorder(() => this.time.now);
    this.flap.onFlap = () => {
      this.recorder.record('down');
      this.group.flap();
      getBus(this).emit('flight:input', { kind: 'flap' });
    };
    this.flap.onHoldEnd = () => this.recorder.record('up');

    this.cameraRig.followCentroid(this.group.centroidX, this.group.centroidY);

    this.matter.world.on('collisionstart', this.handleCollision, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, this.detach, this);
    this.emitHud();
    this.time.delayedCall(0, () => this.emitHud());
  }

  update(_time: number, delta: number): void {
    this.physicsSteps = 0;

    if (this.phase.is('playing')) {
      this.elapsedMs += delta;
      if (!this.showedHold && this.flap.holdDurationMs >= 420) {
        this.showedHold = true;
        getBus(this).emit('flight:input', { kind: 'hold' });
      }
      const leader = this.group.first;
      if (leader) this.cameraRig.update(leader.velocityX, this.group.spread);

      const startedAt = performance.now();
      this.physicsClock.step(delta, () => {
        this.group.update(this.flap.isHolding);
        this.matter.world.step(FIXED_STEP_MS);
        this.physicsSteps += 1;
      });
      this.perf.sample(performance.now() - startedAt, delta);

      this.cameraRig.followCentroid(this.group.centroidX, this.group.centroidY);

      const currentLeader = this.group.first;
      if (currentLeader && currentLeader.y > this.level.height + 120) {
        this.kill(currentLeader);
      }
      if (this.group.size === 0 && this.phase.set('dying')) {
        this.flap.setEnabled(false);
        this.reportEnd(false);
      }
    }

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
      if (!this.phase.is('playing')) break;
      if (!pairHasLabel(pair, 'clony')) continue;
      const other = otherLabel(pair, 'clony');
      if (!other) continue;

      if (isHazardLabel(other)) {
        const member = this.memberFromPair(pair);
        if (member) this.kill(member);
      } else if (other === PORTAL_LABEL) {
        this.finish();
      } else if (this.levelRuntime.tryCollectEgg(pair)) {
        this.emitHud();
      } else if (other.startsWith(POWERUP_LABEL_PREFIX)) {
        const collected = this.levelRuntime.tryCollectPowerUp(pair, other);
        if (!collected) continue;
        this.group.apply(collected.type);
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
    this.group.kill(member);
    this.cameraRig.shake();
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

    this.reportEnd(true);
  }

  private reportEnd(won: boolean): void {
    getBus(this).emit('run:finished', {
      levelId: this.level.id,
      won,
      eggs: this.levelRuntime.eggsCollected,
      eggsTotal: this.levelRuntime.eggsTotal,
      survivors: this.group.size,
      deaths: this.group.deaths,
      elapsedMs: this.elapsedMs,
    });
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

  private detach(): void {
    // Phaser can shut down the Matter plugin before this listener runs.
    this.matter.world?.off('collisionstart', this.handleCollision, this);
    this.flap.destroy();
    this.group.destroy();
    this.levelRuntime.destroy();
  }
}
