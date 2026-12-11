import { drawTigribDecoration } from '../art/TigribDecoration';
import { Graphics, Sprite, type Texture } from 'pixi.js';
import { GardenPresentation } from '../art/GardenPresentation';
import { GARDEN_MODE } from '../art/gardenMode';
import { getPalette, type Palette } from '../art/palette';
import { TEXTURES } from '../art/textures';
import { CameraRig } from '../core/CameraRig';
import { colliderWithLabel } from '../core/Collision';
import { DebugOverlay } from '../core/DebugOverlay';
import type { Engine } from '../core/Engine';
import { FlapController } from '../core/FlapController';
import type { Input } from '../core/input/Input';
import type { GameAction } from '../core/input/actions';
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
import { PHYSICS } from '../game/config';
import { timing } from '../game/animations/animations';
import { Particles } from '../game/animations/Particles';
import { animationDemo } from '../game/animations/demo';
import { loadSettings } from '../backend/storage/settings';
import { VIEW_HEIGHT, VIEW_WIDTH } from '../game/constants';
import { isHazardLabel } from '../gameplay/hazards';
import { PORTAL_LABEL } from '../gameplay/portals';
import { POWERUP_COLORS, POWERUP_LABEL_PREFIX } from '../gameplay/powerups';
import { loadLevel, onLevelHotReload, requestedLevelId } from '../levels/loader';
import type { Level } from '../levels/schema';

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
  private particles!: Particles;
  private shakeEnabled = true;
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
  private attemptEnded = false;

  /** Without a selected ID, retain the editor's direct play-test flow. */
  constructor(private readonly selectedLevel?: string) {}

  create(ctx: SceneContext): void {
    this.ctx = ctx;
    this.engine = ctx.engine;
    const { engine } = ctx;
    const renderer = engine.renderer;
    this.step = 0;
    this.attemptEnded = false;
    this.finale = undefined;
    this.phase = new PhaseMachine<GamePhase>('playing', (next, previous) => {
      engine.events.emit('phase:changed', { phase: next, previous });
    });

    this.world = new PhysicsWorld({ gravityY: PHYSICS.gravity, pixelsPerMeter: PHYSICS.pixelsPerMeter });
    ctx.onDispose(() => this.world.destroy());

    this.level = loadLevel(this.selectedLevel ?? requestedLevelId());
    if (!this.selectedLevel && new URLSearchParams(location.search).get('animation-demo') === '1') {
      this.level = animationDemo(this.level);
    }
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
    this.particles = new Particles(ctx);
    this.shakeEnabled = loadSettings().shake !== false && !matchMedia('(prefers-reduced-motion: reduce)').matches;
    ctx.onDispose(engine.events.on('settings:shake', ({ enabled }) => {
      this.shakeEnabled = enabled && !matchMedia('(prefers-reduced-motion: reduce)').matches;
      if (!this.shakeEnabled) renderer.camera.clearShake();
    }));
    ctx.onDispose(engine.events.on('game:pause', ({ paused }) => {
      ctx.paused = paused;
      renderer.camera.animationPaused = paused;
      this.flap.setEnabled(!paused && this.phase.is('playing'));
      this.garden?.setPaused(paused);
    }));
    ctx.onDispose(engine.events.on('game:skip-finale', () => {
      if (this.phase.is('complete')) this.endAttempt(true);
    }));
    drawTigribDecoration(ctx, this.level);
    this.cameraRig = new CameraRig(renderer.camera, this.level.width, this.level.height);
    this.debug = new DebugOverlay(ctx);
    if (canvas && glass) this.garden = new GardenPresentation(ctx, this.world, canvas, glass, this.level);

    this.group = new CloneGroup(
      ctx, this.world, engine.texture(TEXTURES.clony), new Rng(DEFAULT_SEED),
      this.level.spawn.x, this.level.spawn.y, Boolean(this.garden), this.level.scrollSpeed,
    );
    this.flap = new FlapController(engine.input as Input<GameAction>);
    this.recorder = new ReplayRecorder(() => this.step);
    this.flap.onFlap = () => {
      this.recorder.record('down');
      this.group.flap();
      engine.events.emit('flight:input', { kind: 'flap' });
    };
    this.flap.onHoldEnd = () => this.recorder.record('up');

    this.cameraRig.start(this.group.centroidX, this.group.centroidY);

    if (this.garden) ctx.onDispose(engine.input.onPress('restart', () => { if (!ctx.paused) ctx.restart(); }));
    // Редактор сохранил этот уровень → перезапуск с новой геометрией без перезагрузки страницы.
    ctx.onDispose(onLevelHotReload((id) => {
      if (id !== this.level.id) return;
      engine.events.emit('level:reloaded', { levelId: id });
      ctx.restart();
    }));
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
    this.group.update(this.flap.isHolding);
    const animationStep = stepMs * this.ctx.animationRate;
    this.garden?.stepMachinery(animationStep, this.group.all);
    const contacts = this.world.step(stepMs / 1000);
    for (const member of this.group.all) member.constrainCeiling(Boolean(this.garden));
    this.handleContacts(contacts);
    if (this.phase.is('playing')) {
      this.levelRuntime.stepHazards(animationStep, this.group.all, (member) => this.kill(member), (x, y) => {
        this.particles.emit('mine', x, y, 0xffb06a);
        if (this.shakeEnabled) this.cameraRig.shake(210, 0.005);
      });
    }

    const leader = this.group.first;
    if (leader && leader.y > this.level.height + 120) this.kill(leader);
    if (this.group.size === 0 && this.phase.set('dying')) {
      this.flap.setEnabled(false);
      this.ctx.scheduler.after(540, () => this.endAttempt(false));
    }
    this.step += 1;
  }

  update(deltaMs: number, alpha: number): void {
    const playing = this.phase.is('playing');
    const leader = this.group.first;
    if (playing && leader) {
      this.cameraRig.update(deltaMs, leader.velocityX, this.group.spread);
      if (this.selectedLevel) this.engine.events.emit('flight:position', { levelId: this.selectedLevel, x: leader.x });
    }
    this.levelRuntime.update(deltaMs);
    this.particles.update(deltaMs);

    let renderX = 0;
    let renderY = 0;
    for (const member of this.group.all) {
      if (!this.finale) member.render(alpha, deltaMs);
      renderX += member.pose.x;
      renderY += member.pose.y;
    }
    if (this.finale) {
      this.updateFinale(this.finale);
    } else if (this.group.size) {
      this.cameraRig.followCentroid(renderX / this.group.size, renderY / this.group.size);
    }
    this.garden?.update(this.group.all, deltaMs, playing, this.ctx.animationRate);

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
    this.engine.renderer.camera.animationPaused = false;
    this.engine.renderer.camera.clearShake();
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

      if (isHazardLabel(other.label)) {
        this.kill(member);
      } else if (other.label === 'platform') {
        const normal = this.world.contactNormal(self, other);
        if (!normal) continue;
        const speed = member.incomingY * normal.y + member.incomingX * normal.x;
        const wall = Math.abs(normal.x) > Math.abs(normal.y);
        member.impact(Math.sign(wall ? normal.x : normal.y), speed, wall);
        if (speed >= 2.5) this.particles.emit('impact', member.x + normal.x * 11, member.y + normal.y * 11, 0xd5b9e8, normal);
      } else if (other.label === PORTAL_LABEL) {
        this.finish();
        return;
      } else if (other.label.startsWith(POWERUP_LABEL_PREFIX)) {
        const collected = this.levelRuntime.tryCollectPowerUp(other);
        if (!collected) continue;
        this.group.apply(collected.type);
        this.ctx.animationRate = this.group.state.timeScale;
        const { type, x, y } = collected;
        if (type === 'duplicate' || type === 'super-clone' || type === 'size-up' || type === 'size-down') {
          this.powerupRing(x, y, POWERUP_COLORS[type], type === 'size-down');
        }
        this.engine.events.emit('powerup:collected', collected);
        this.particles.emit('bonus', x, y, POWERUP_COLORS[type]);
        this.emitHud();
      } else {
        const egg = this.levelRuntime.tryCollectEgg(other);
        if (!egg) continue;
        this.particles.emit('egg', egg.x, egg.y, 0xffe6a8);
        const point = this.engine.renderer.worldToClient(egg.x, egg.y);
        this.engine.events.emit('egg:collected', { ...point, count: this.levelRuntime.eggsCollected });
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
      duration: timing.bonus_collect,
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
    this.particles.emit('death', x, y, 0xcaa7f4);
    if (this.shakeEnabled && this.group.size === 0) this.cameraRig.shake(180, 0.004);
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
    this.garden?.activateStation();
    this.engine.events.emit('level:complete', {
      levelId: this.level.id,
      eggs: this.levelRuntime.eggsCollected,
      deaths: this.group.deaths,
    });

    const { x, y } = this.level.portal;
    this.particles.emit('portal', x, y, 0xb9dbff);
    const glow = this.ctx.add('fx', new Graphics());
    glow.position.set(x, y);
    glow.blendMode = 'add';
    this.finale = { started: this.ctx.scheduler.now, glow };
    this.cameraRig.followCentroid(x, y);
    this.ctx.scheduler.after(timing.portal_arrival, () => this.setEnding(true));
    this.ctx.scheduler.after(timing.portal_finish, () => this.endAttempt(true));
  }

  private endAttempt(won: boolean): void {
    if (this.attemptEnded) return;
    this.attemptEnded = true;
    if (!this.selectedLevel) {
      this.ctx.restart();
      return;
    }
    this.engine.events.emit('run:finished', {
      levelId: this.selectedLevel,
      won,
      eggs: this.levelRuntime.eggsCollected,
      eggsTotal: this.levelRuntime.eggsTotal,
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
      member.arriveAt(x, y, clamp((elapsed - delay) / (timing.portal_arrival - delay), 0, 1), index);
    });

    const charge = clamp(elapsed / timing.portal_arrival, 0, 1);
    const release = clamp((elapsed - timing.portal_arrival) / timing.portal_release, 0, 1);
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
  }
}
