import { drawTigribDecoration } from '../../../game/animations/TigribDecoration';
import { Graphics, Sprite, type Texture } from 'pixi.js';
import { GardenPresentation } from '../../../game/animations/GardenPresentation';
import { GARDEN_MODE } from '../../../game/animations/gardenMode';
import { getPalette, type Palette } from '../../../game/animations/palette';
import { TEXTURES } from '../../../game/animations/textures';
import { CameraRig } from '../core/CameraRig';
import { colliderWithLabel } from '../core/Collision';
import { DebugOverlay } from '../core/DebugOverlay';
import type { Engine } from '../core/Engine';
import { FlapController } from '../core/FlapController';
import type { Input } from '../core/input/Input';
import type { GameAction } from '../core/input/actions';
import { hasLeftLevel } from '../core/LevelEdges';
import { LevelRuntime } from '../core/LevelRuntime';
import { clamp, Ease, lerp } from '../core/math';
import { PhaseMachine, type GamePhase } from '../core/PhaseMachine';
import { PhysicsWorld, type Contact } from '../core/physics/PhysicsWorld';
import { ParallaxLayer } from '../core/render/ParallaxLayer';
import { SilhouetteFilter } from '../core/render/filters/SilhouetteFilter';
import { ReplayRecorder } from '../core/Replay';
import { DEFAULT_SEED, Rng } from '../core/Rng';
import type { Scene, SceneContext } from '../core/scene/Scene';
import { CloneGroup } from '../entities/CloneGroup';
import { CLONY_LABEL, type Clony } from '../entities/Clony';
import { PHYSICS } from '../../../app/config';
import { VIEW_HEIGHT, VIEW_WIDTH } from '../../../app/constants';
import { isLethalHazard } from '../gameplay/hazards';
import { reachedPortal } from '../gameplay/portals/pull';
import { POWERUP_COLORS, POWERUP_LABEL_PREFIX } from '../gameplay/powerups';
import { loadLevel, onLevelHotReload, requestedLevelId } from '../../../game/levels/loader';
import type { Level } from '../../../game/levels/schema';

const PORTAL_ARRIVAL_MS = 850;
const PARALLAX_HEIGHT = VIEW_HEIGHT + 40;

interface Finale {
  started: number;
  glow: Graphics;
}

/**
 * Игровая сцена — оркестратор: физика и логика в fixedUpdate (60 Гц),
 * интерполяция, камера и анимация в update (каждый кадр).
 */
export class GameScene implements Scene {
  private ctx!: SceneContext;
  private engine!: Engine;
  private level!: Level;
  private world!: PhysicsWorld;
  private levelRuntime!: LevelRuntime;
  private group!: CloneGroup;
  private flap!: FlapController;
  private cameraRig!: CameraRig;
  private debug!: DebugOverlay;
  private recorder!: ReplayRecorder;
  private phase!: PhaseMachine<GamePhase>;
  private garden: GardenPresentation | undefined;
  private finale: Finale | undefined;
  /** Номер шага с начала попытки: время для replay. */
  private step = 0;
  private elapsedMs = 0;
  private heldMs = 0;
  private showedHold = false;
  private reportedGroupSize = -1;

  /** Without a selected ID, retain the editor's direct play-test flow. */
  constructor(private readonly selectedLevel?: string, private readonly draft?: Level) {}

  create(ctx: SceneContext): void {
    this.ctx = ctx;
    this.engine = ctx.engine;
    const { engine } = ctx;
    engine.loop.setTimeScale(1);
    ctx.onDispose(() => engine.loop.setTimeScale(1));
    const renderer = engine.renderer;
    this.step = 0;
    this.finale = undefined;
    this.phase = new PhaseMachine<GamePhase>('playing', (next, previous) => {
      engine.events.emit('phase:changed', { phase: next, previous });
    });

    this.world = new PhysicsWorld({ gravityY: PHYSICS.gravity, pixelsPerMeter: PHYSICS.pixelsPerMeter });
    ctx.onDispose(() => this.world.destroy());

    this.level = this.draft ?? loadLevel(this.selectedLevel ?? requestedLevelId());
    const classic = getPalette(this.level.theme);
    const backdrop = GARDEN_MODE ? document.querySelector<HTMLCanvasElement>('#atmosphere') : null;
    const glass = GARDEN_MODE ? document.querySelector<HTMLCanvasElement>('#glass-overlay') : null;
    const canvas = backdrop && glass ? backdrop : null;
    const palette = canvas ? { ...classic, ground: 0x141123, accent: 0xcdaedb } : classic;
    this.setEnding(false);

    if (canvas && glass) {
      renderer.setBackground(0x000000, 0);
    } else {
      renderer.setBackground(palette.sky, 1);
      this.buildClassicLook(palette);
    }

    this.levelRuntime = new LevelRuntime(ctx, this.world, this.level, palette);
    drawTigribDecoration(ctx, this.level);
    this.cameraRig = new CameraRig(renderer.camera, this.level.height);
    this.debug = new DebugOverlay(ctx);
    if (canvas && glass) this.garden = new GardenPresentation(ctx, canvas, glass, this.level);

    this.group = new CloneGroup(
      ctx, this.world, engine.texture(TEXTURES.clony), new Rng(DEFAULT_SEED),
      this.level.spawn.x, this.level.spawn.y, Boolean(this.garden), this.level.scrollSpeed,
    );
    this.flap = new FlapController(engine.input as Input<GameAction>);
    this.recorder = new ReplayRecorder(() => this.step);
    this.flap.onFlap = () => {
      this.recorder.record('down');
      this.group.flap(this.level.portal);
      engine.events.emit('flight:input', { kind: 'flap' });
    };
    this.flap.onHoldEnd = () => this.recorder.record('up');
    ctx.listen('game:pause', () => this.flap.setEnabled(false));
    ctx.listen('game:resume', () => this.flap.setEnabled(this.phase.is('playing')));
    if (engine.loop.isPaused) this.flap.setEnabled(false);

    const leader = this.group.first;
    this.cameraRig.start(leader?.pose.x ?? this.level.spawn.x);

    if (this.garden || this.draft) ctx.onDispose(engine.input.onPress('restart', () => ctx.restart()));
    // Редактор сохранил этот уровень → перезапуск с новой геометрией без перезагрузки страницы.
    ctx.onDispose(onLevelHotReload((id) => {
      if (id !== this.level.id) return;
      engine.events.emit('level:reloaded', { levelId: id });
      ctx.restart();
    }));
    engine.events.emit('level:started', { levelId: this.level.id });
    this.emitHud();
    ctx.scheduler.after(0, () => this.emitHud());
  }

  fixedUpdate(stepMs: number): void {
    if (!this.phase.is('playing')) return;
    this.elapsedMs += stepMs;
    this.flap.step();
    if (!this.showedHold) {
      this.heldMs = this.flap.isHolding ? this.heldMs + stepMs : 0;
      if (this.heldMs >= 420) {
        this.showedHold = true;
        this.engine.events.emit('flight:input', { kind: 'hold' });
      }
    }
    const portal = this.level.portal;
    this.group.update(this.flap.isHolding, portal);
    const contacts = this.world.step(stepMs / 1000);
    for (const member of this.group.all) {
      member.constrainCeiling(Boolean(this.garden));
      member.updateRolling();
    }
    this.handleContacts(contacts);

    if (this.group.all.some((member) => reachedPortal(member, portal))) {
      this.finish();
      return;
    }
    for (let i = this.group.size - 1; i >= 0; i--) {
      const member = this.group.all[i]!;
      if (hasLeftLevel(member, this.level)) this.kill(member);
    }
    if (this.group.size === 0 && this.phase.set('dying')) {
      this.flap.setEnabled(false);
      this.engine.loop.setTimeScale(1);
      this.engine.events.emit('swarm:died', { levelId: this.level.id, deaths: this.group.deaths });
      this.ctx.scheduler.after(this.selectedLevel ? 400 : 540, () => this.endAttempt(false));
    }
    this.step += 1;
  }

  update(deltaMs: number, alpha: number): void {
    const playing = this.phase.is('playing');
    const leader = this.group.first;
    if (playing && leader && this.selectedLevel) {
      this.engine.events.emit('flight:position', { levelId: this.selectedLevel, x: leader.x });
    }
    this.levelRuntime.update(deltaMs);

    if (this.finale) {
      this.updateFinale(this.finale);
    } else {
      for (const member of this.group.all) member.render(alpha, deltaMs);
    }
    if (leader) this.cameraRig.followPlayer(leader.pose.x);
    this.garden?.update(this.group.all, deltaMs, playing);

    const { perf, renderer } = this.engine;
    const camera = renderer.camera;
    this.debug.update({
      phase: this.phase.phase,
      fps: perf.fps,
      frameMs: perf.lastFrameMs,
      physicsMs: perf.lastPhysicsMs,
      renderMs: perf.lastRenderMs,
      steps: perf.steps,
      inputEvents: this.recorder.count,
      clones: this.group.size,
      pooled: this.group.pooledCount,
      bodies: this.world.bodyCount,
      colliders: this.world.colliderCount,
      zoom: camera.zoom,
      offsetX: camera.followOffset.x,
      quality: renderer.quality.level,
      states: this.activeStates(),
    });
  }

  destroy(): void {
    this.garden?.destroy();
    this.garden = undefined;
    this.flap.destroy();
    this.group.destroy();
    this.levelRuntime.destroy();
    this.engine.renderer.camera.stopFollow();
  }

  /** Классический вид: небо, параллакс с туманом, силуэтный шейдер рельефа, пост-обработка. */
  private buildClassicLook(palette: Palette): void {
    const { ctx } = this;
    const renderer = this.engine.renderer;
    const quality = renderer.quality;

    ctx.add('sky', new Graphics()).rect(0, 0, VIEW_WIDTH, VIEW_HEIGHT).fill(palette.sky);

    const fog = (density: number) => (quality.fog
      ? { color: palette.sky, density, heightFog: 0.22, noise: 0.18, octaves: quality.fogOctaves }
      : null);
    const band = (name: string, factor: number, period: number, density: number, draw: (g: Graphics, x: number) => void): void => {
      const g = new Graphics();
      // Фигуры шире периода рисуем со сдвигами ±period — тайл бесшовный.
      for (const x of [-period, 0, period]) draw(g, x);
      const texture = renderer.generateTexture(g, period, PARALLAX_HEIGHT);
      g.destroy();
      const layer = new ParallaxLayer(renderer, `parallax-${name}`, { factor, fog: fog(density) });
      layer.addStrip(texture, 0);
      ctx.onDispose(() => {
        layer.destroy();
        texture.destroy(true);
      });
    };

    band('far', 0.15, 320, 0.42, (g, x) => {
      g.ellipse(x, 430, 210, 130).fill({ color: palette.far, alpha: 0.5 });
    });
    band('mid', 0.35, 220, 0.26, (g, x) => {
      g.poly([x, 500, x + 130, 300, x + 260, 500]).fill({ color: palette.mid, alpha: 0.65 });
    });
    band('near', 0.6, 180, 0.12, (g, x) => {
      g.rect(x + 60, 430, 18, 110).fill({ color: palette.near, alpha: 0.85 });
      g.ellipse(x + 69, 420, 45, 35).fill({ color: palette.near, alpha: 0.85 });
    });

    if (quality.silhouette) {
      const silhouette = new SilhouetteFilter({ color: palette.ground, rimColor: palette.accent, strength: 0.85, rim: 0.5 });
      const terrain = renderer.layers.get('terrain');
      terrain.filters = [silhouette];
      // Без filterArea Pixi считал бы границы всего уровня (3200+ px) каждый кадр.
      terrain.filterArea = renderer.screenRect;
      ctx.onDispose(() => {
        terrain.filters = [];
        terrain.filterArea = undefined;
        silhouette.destroy();
      });
    }

    renderer.enablePostFx({ vignette: 0.5, grain: 0.03, saturation: 0.92, contrast: 1.05 });
    ctx.onDispose(() => renderer.disablePostFx());
  }

  private handleContacts(contacts: readonly Contact[]): void {
    for (const contact of contacts) {
      if (!this.phase.is('playing')) return;
      if (!contact.started) continue;
      const self = colliderWithLabel(contact, CLONY_LABEL);
      if (!self) continue;
      const other = self === contact.a ? contact.b : contact.a;
      const member = self.data as Clony;
      if (!this.group.all.includes(member)) continue;

      if (isLethalHazard(other.label, this.group.state)) {
        this.kill(member);
      } else if (other.label === 'platform') {
        const normal = this.world.contactNormal(self, other);
        if (!normal || Math.abs(normal.y) <= 0.7) continue;
        const direction = Math.sign(normal.y);
        member.impact(direction, member.incomingY * direction);
      } else if (this.levelRuntime.tryCollectEgg(other)) {
        this.engine.events.emit('egg:collected', {
          levelId: this.level.id, count: this.levelRuntime.eggsCollected, total: this.levelRuntime.eggsTotal,
        });
        this.emitHud();
      } else if (other.label.startsWith(POWERUP_LABEL_PREFIX)) {
        const collected = this.levelRuntime.tryCollectPowerUp(other);
        if (!collected) continue;
        this.group.apply(collected.type);
        const { type, x, y } = collected;
        if (type === 'time-fast' || type === 'time-slow') this.engine.loop.setTimeScale(this.group.state.timeScale);
        if (type === 'duplicate' || type === 'super-clone' || type === 'size-up' || type === 'size-down') {
          this.powerupRing(x, y, POWERUP_COLORS[type], type === 'size-down');
        }
        this.engine.events.emit('powerup:collected', collected);
        this.engine.events.emit('powerup:picked', collected);
        this.emitHud();
      }
    }
  }

  private powerupRing(x: number, y: number, color: number, shrinking: boolean): void {
    const ring = this.ctx.add('fx', new Graphics());
    ring.position.set(x, y);
    ring.circle(0, 0, 17).stroke({ width: 2, color, alpha: 0.9 });
    ring.circle(0, 0, 23).stroke({ width: 1, color: 0xf6e6ff, alpha: 0.55 });
    const from = shrinking ? 1.65 : 0.55;
    const to = shrinking ? 0.32 : 2.45;
    ring.scale.set(from);
    this.ctx.scheduler.tween({
      duration: 420,
      ease: Ease.sineOut,
      onUpdate: (t) => {
        ring.scale.set(lerp(from, to, t));
        ring.alpha = 1 - t;
      },
      onComplete: () => ring.destroy(),
    });
  }

  private kill(member: Clony): void {
    if (!this.phase.is('playing')) return;
    const { x, y } = member;
    if (this.garden) this.garden.burst(member);
    else this.deathEcho(member.sprite.texture, member.sprite, x, y);
    this.group.kill(member);
    this.cameraRig.shake(95, 0.0015);
    this.engine.events.emit('clone:died', { x, y });
    this.emitHud();
  }

  private deathEcho(texture: Texture, source: Sprite, x: number, y: number): void {
    const echo = this.ctx.add('fx', new Sprite(texture));
    echo.anchor.set(0.5);
    echo.position.set(x, y);
    echo.rotation = source.rotation;
    echo.tint = 0xf4c6ff;
    const sx = source.scale.x;
    const sy = source.scale.y;
    const angle = echo.rotation;
    echo.scale.set(sx, sy);
    this.ctx.scheduler.chain([
      {
        duration: 85,
        ease: Ease.sineOut,
        onUpdate: (t) => echo.scale.set(lerp(sx, sx * 1.28, t), lerp(sy, sy * 0.78, t)),
      },
      {
        duration: 300,
        ease: Ease.quadOut,
        onUpdate: (t) => {
          echo.scale.set(lerp(sx * 1.28, 0.1, t), lerp(sy * 0.78, 0.1, t));
          echo.alpha = 1 - t;
          echo.rotation = angle + (t * 65 * Math.PI) / 180;
          echo.y = y - 18 * t;
        },
      },
    ], () => echo.destroy());
  }

  private finish(): void {
    if (!this.phase.set('complete')) return;
    this.flap.setEnabled(false);
    this.engine.loop.setTimeScale(1);
    const { x, y } = this.level.portal;
    this.engine.events.emit('portal:entered', { levelId: this.level.id, x, y });
    const completion = {
      levelId: this.level.id,
      eggs: this.levelRuntime.eggsCollected,
      deaths: this.group.deaths,
    };
    this.engine.events.emit('level:complete', completion);
    this.engine.events.emit('level:completed', completion);

    const glow = this.ctx.add('fx', new Graphics());
    glow.position.set(x, y);
    glow.blendMode = 'add';
    this.finale = { started: this.ctx.scheduler.now, glow };
    this.ctx.scheduler.after(PORTAL_ARRIVAL_MS, () => this.setEnding(true));
    this.ctx.scheduler.after(2400, () => this.endAttempt(true));
  }

  private endAttempt(won: boolean): void {
    if (!this.selectedLevel) {
      this.ctx.restart();
      return;
    }
    this.engine.events.emit('run:finished', {
      levelId: this.selectedLevel,
      won,
      eggs: this.levelRuntime.eggsCollected,
      eggsTotal: this.levelRuntime.eggsTotal,
      collectedEggIds: this.levelRuntime.collectedEggIds,
      survivors: this.group.size,
      deaths: this.group.deaths,
      elapsedMs: this.elapsedMs,
    });
  }

  private updateFinale({ started, glow }: Finale): void {
    const elapsed = this.ctx.scheduler.now - started;
    const { x, y } = this.level.portal;
    this.group.all.forEach((member, index) => {
      const delay = Math.min(index * 28, 230);
      member.arriveAt(x, y, clamp((elapsed - delay) / (PORTAL_ARRIVAL_MS - delay), 0, 1), index);
    });

    const charge = clamp(elapsed / PORTAL_ARRIVAL_MS, 0, 1);
    const release = clamp((elapsed - PORTAL_ARRIVAL_MS) / 990, 0, 1);
    const flash = (1 - release) ** 3;
    const halo = 30 + 87 * Ease.cubicOut(release);
    glow.clear();
    glow.circle(0, 0, halo).fill({ color: 0xc396ff, alpha: 0.09 * charge * flash });
    glow.circle(0, 0, 6 + 12 * charge).fill({ color: 0xf4deff, alpha: 0.5 * charge ** 3 * flash });
    glow.circle(0, 0, halo).stroke({ width: 2, color: 0xe9c5ff, alpha: 0.85 * charge * flash });
    glow.circle(0, 0, halo * 0.73).stroke({ width: 1, color: 0x9fe5ff, alpha: 0.6 * charge * flash });
    for (let i = 0; i < 14; i++) {
      const angle = (i * Math.PI * 2) / 14 + charge * 1.2;
      const radius = halo * (0.72 + (i % 4) * 0.12);
      glow.circle(Math.cos(angle) * radius, Math.sin(angle) * radius, 1.2 + (i % 3) * 0.6)
        .fill({ color: i % 2 ? 0xf0d4ff : 0x9fe5ff, alpha: charge * flash });
    }
  }

  private setEnding(visible: boolean): void {
    const ending = document.querySelector<HTMLElement>('#ending');
    if (!ending) return;
    ending.dataset.visible = String(visible);
    ending.textContent = visible ? (GARDEN_MODE ? 'Сигнал принят' : 'Уровень пройден') : '';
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
    const events = this.engine.events;
    events.emit('hud:update', {
      title: `${this.level.name} · ${this.level.theme}`,
      clones: this.group.size,
      eggs: this.levelRuntime.eggsCollected,
      eggsTotal: this.levelRuntime.eggsTotal,
      deaths: this.group.deaths,
      states: this.activeStates(),
    });
    events.emit('group:changed', { size: this.group.size });
    if (this.reportedGroupSize !== this.group.size) {
      this.reportedGroupSize = this.group.size;
      events.emit('clones:changed', { size: this.group.size });
    }
  }
}
