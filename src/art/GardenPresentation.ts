import type { Graphics } from 'pixi.js';
import type { Engine } from '../core/Engine';
import { clamp01, Ease, pingPong } from '../core/math';
import type { Camera, Point } from '../core/render/Camera';
import type { PhysicsWorld } from '../core/physics/PhysicsWorld';
import type { SceneContext } from '../core/scene/Scene';
import type { Clony } from '../entities/Clony';
import {
  GARDEN_ROBOT_DIAMETER, GARDEN_SATELLITE_DIAMETER, satelliteOrbitRadius,
} from '../game/flightCeiling';
import type { Level } from '../levels/schema';
import type { CameraMotion } from './ForestAtmosphere';
import { GLASS_ART, GlassSurface } from './GlassDuo';
import { FirstFlightScenery } from './FirstFlightScenery';
import { drawGardenDecks, makeGardenPortalGlow } from './GardenStructures';
import { EclipseScenery } from './EclipseScenery';
import { RouteMachinery } from './RouteMachinery';

const BURST_MS = 480;

interface GlassBurst {
  shell: GlassSurface;
  pose: Readonly<Clony['pose']>;
  size: number;
  drift: number;
  age: number;
}

/** Paints only character art at display resolution; the team engine owns its bodies. */
export class GardenPresentation {
  private readonly shells = new Map<Clony, GlassSurface>();
  private readonly satellite: GlassSurface;
  private refreshAt = 0;
  private refreshCursor = 0;
  private orbit = -0.75;
  private readonly engine: Engine;
  private readonly camera: Camera;
  private readonly glassImage: HTMLImageElement;
  private readonly ctx: CanvasRenderingContext2D;
  private readonly screenPoint: Point = { x: 0, y: 0 };
  private readonly bursts: GlassBurst[] = [];
  private readonly satelliteCenter: Point = { x: 0, y: 0 };
  private readonly portalGlow: Graphics;
  private readonly offPostRender: () => void;
  private readonly firstFlight: FirstFlightScenery | undefined;
  private readonly scenery: EclipseScenery;
  private readonly machinery: RouteMachinery;
  private time = 0;
  private hasSatelliteCenter = false;
  private members: readonly Clony[] = [];
  private lastMotion?: CameraMotion;

  constructor(
    scene: SceneContext,
    world: PhysicsWorld,
    private readonly backdrop: HTMLCanvasElement,
    private readonly overlay: HTMLCanvasElement,
    private readonly level: Level,
  ) {
    this.engine = scene.engine;
    this.camera = this.engine.renderer.camera;
    this.glassImage = this.engine.image(GLASS_ART);
    const ctx = overlay.getContext('2d');
    if (!ctx) throw new Error('Glass overlay needs Canvas 2D.');
    this.ctx = ctx;
    this.satellite = new GlassSurface(this.glassImage, 'satellite');
    scene.add('terrain', drawGardenDecks(level.platforms));
    if (level.id === 'level-01') this.firstFlight = new FirstFlightScenery(scene, level);
    this.scenery = new EclipseScenery(scene, level);
    this.machinery = new RouteMachinery(scene, world, level);
    this.portalGlow = scene.add('items', makeGardenPortalGlow(level.portal));
    this.portalGlow.zIndex = -1;
    // Отражения рисуются после кадра Pixi, когда камера и позы уже посчитаны.
    this.offPostRender = this.engine.loop.onPostRender(this.paint);
  }

  stepMachinery(delta: number, members: readonly Clony[]): void {
    this.machinery.step(delta, members);
  }

  update(members: readonly Clony[], delta: number, playing: boolean, rate: number): void {
    this.members = members;
    this.time += delta;
    this.firstFlight?.update(delta);
    this.portalGlow.alpha = 1 - 0.45 * Ease.sineInOut(pingPong(this.time, 930));
    const leader = members[0];
    const camera = this.camera;
    if (leader && playing) this.orbit += Math.min(delta, 50) * 0.0031;
    if (leader) {
      const blend = this.hasSatelliteCenter ? 1 - Math.exp(-Math.min(delta, 50) / 42) : 1;
      this.satelliteCenter.x += (leader.pose.x - this.satelliteCenter.x) * blend;
      this.satelliteCenter.y += (leader.pose.y - this.satelliteCenter.y) * blend;
    }
    this.hasSatelliteCenter = Boolean(leader);
    for (let i = this.bursts.length - 1; i >= 0; i--) {
      const burst = this.bursts[i]!;
      burst.age += Math.min(delta, 50);
      if (burst.age >= BURST_MS) this.bursts.splice(i, 1);
    }

    const view = camera.worldView;
    this.scenery.update(delta, members, view);
    this.machinery.render(delta, view);
    const motion: CameraMotion = {
      levelId: this.level.id,
      worldX: view.x,
      travel: clamp01(view.x / Math.max(1, this.level.width - view.width)),
      height: leader ? clamp01(leader.pose.y / this.level.height) : 0.5,
      frozen: !playing,
      rate,
      theme: this.level.theme,
    };
    this.lastMotion = motion;
    this.engine.events.emit('atmosphere:frame', motion);

    for (const member of members) {
      if (!this.shells.has(member)) {
        this.shells.set(member, new GlassSurface(this.glassImage, 'robot'));
      }
    }
  }

  setPaused(paused: boolean): void {
    if (this.lastMotion) this.engine.events.emit('atmosphere:frame', { ...this.lastMotion, paused });
  }

  activateStation(): void {
    this.scenery.activate();
  }

  burst(member: Clony): void {
    const shell = this.shells.get(member);
    if (!shell) return;
    this.shells.delete(member);
    this.bursts.push({
      shell,
      pose: { ...member.pose },
      size: GARDEN_ROBOT_DIAMETER * member.pose.size,
      drift: member.velocityX * 4,
      age: 0,
    });
  }

  private readonly paint = (): void => {
    const { ctx, overlay, camera, backdrop, members } = this;
    const renderer = this.engine.renderer;
    const frame = renderer.canvas.getBoundingClientRect();
    const area = overlay.getBoundingClientRect();
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const width = Math.max(1, Math.round(area.width * dpr));
    const height = Math.max(1, Math.round(area.height * dpr));
    if (overlay.width !== width || overlay.height !== height) {
      overlay.width = width;
      overlay.height = height;
    }
    ctx.resetTransform();
    ctx.clearRect(0, 0, width, height);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    if (!members.length && !this.bursts.length) return;

    const scale = renderer.viewScale * dpr;
    const ox = (frame.left - area.left) * dpr;
    const oy = (frame.top - area.top) * dpr;
    const now = this.engine.loop.now;
    const refresh = now >= this.refreshAt;
    if (refresh) this.refreshAt = now + 30;
    const leader = members[0];
    const extras = Math.max(0, members.length - 1);
    const start = extras ? this.refreshCursor % extras : 0;
    if (refresh && extras) this.refreshCursor += Math.min(extras, 5);
    const render = (
      shell: GlassSurface, wx: number, wy: number, size: number, optics: boolean,
      stretchX = 1, stretchY = 1, rotation = 0, opacity = 1, shatter = 0, cube = 0, effect = '',
    ) => {
      // Та же камера, что у Pixi: follow, zoom и shake уже учтены.
      const screen = renderer.worldToClient(wx, wy, 1, this.screenPoint);
      const x = ox + screen.x * dpr;
      const y = oy + screen.y * dpr;
      const w = size * camera.zoom * scale;
      const h = size * camera.zoom * scale;
      const margin = Math.max(w, h);
      if (x + margin < 0 || y + margin < 0 || x - margin > width || y - margin > height) return;
      if (optics) {
        shell.reflect(backdrop, x * backdrop.width / width, y * backdrop.height / height,
          Math.max(w * backdrop.width / width, h * backdrop.height / height));
      }
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(rotation);
      ctx.globalAlpha = opacity;
      shell.paint(ctx, 0, 0, w * stretchX, h * stretchY);
      if (cube > 0.02) {
        ctx.strokeStyle = `rgba(173, 228, 255, ${cube * 0.84})`;
        ctx.lineWidth = Math.max(1, w * 0.028);
        ctx.beginPath();
        ctx.roundRect(-w * 0.45, -h * 0.45, w * 0.9, h * 0.9, w * (0.32 - 0.27 * cube));
        ctx.stroke();
      }
      if (effect) {
        ctx.strokeStyle = effect;
        ctx.lineWidth = Math.max(1, w * 0.033);
        ctx.beginPath();
        ctx.ellipse(0, 0, w * 0.46 * stretchX, h * 0.46 * stretchY, 0, 0.1, effect.startsWith('#92') ? 3.05 : 6.1);
        ctx.stroke();
      }
      ctx.restore();

      if (shatter > 0) {
        ctx.save();
        ctx.translate(x, y);
        ctx.scale(w, h);
        const reach = 0.27 + 0.96 * (1 - (1 - shatter) ** 2);
        for (let i = 0; i < 10; i++) {
          const angle = i * Math.PI * 2 / 10 + Math.sin(i * 3) * 0.21;
          ctx.save();
          ctx.translate(Math.cos(angle) * reach, Math.sin(angle) * reach + shatter ** 2 * 0.34);
          ctx.rotate(angle + shatter * (i % 2 ? 3 : -3));
          ctx.globalAlpha = (1 - shatter) ** 2;
          ctx.fillStyle = i % 2 ? '#f0ceff' : '#9ad9ef';
          ctx.beginPath();
          ctx.moveTo(-0.06, 0);
          ctx.lineTo(0.08, -0.024);
          ctx.lineTo(0.04, 0.038);
          ctx.fill();
          ctx.restore();
        }
        ctx.restore();
      }
    };

    for (let i = 0; i < members.length; i++) {
      const member = members[i]!;
      const optics = refresh && (i === 0 || (i - 1 - start + extras) % extras < 5);
      const { x, y, scaleX, scaleY, rotation } = member.pose;
      render(this.shells.get(member)!, x, y, GARDEN_ROBOT_DIAMETER * member.pose.size,
        optics, scaleX, scaleY, rotation, member.pose.alpha, 0, member.pose.cube,
        member.state.sticky ? '#92efc4' : member.state.bouncy ? '#ffb983' : '');
    }
    if (leader) {
      const radius = satelliteOrbitRadius(leader.pose.size) * leader.pose.alpha;
      render(this.satellite, this.satelliteCenter.x + Math.cos(this.orbit) * radius,
        this.satelliteCenter.y + Math.sin(this.orbit) * radius, GARDEN_SATELLITE_DIAMETER,
        refresh, 1, 1, 0, leader.pose.alpha);
    }

    for (const { shell, pose, size, drift, age } of this.bursts) {
      const flash = Math.sin(Math.PI * 0.5 * clamp01(age / 65));
      const shatter = clamp01((age - 65) / (BURST_MS - 65));
      const fade = (1 - shatter) ** 3;
      render(shell, pose.x + drift * shatter, pose.y - 12 * shatter, size, false,
        (pose.scaleX + 0.26 * flash) * (1 - 0.7 * shatter),
        (pose.scaleY - 0.22 * flash) * (1 - 0.7 * shatter),
        pose.rotation + shatter, fade, shatter);
    }
  };

  destroy(): void {
    this.offPostRender();
    this.ctx.clearRect(0, 0, this.overlay.width, this.overlay.height);
    this.shells.clear();
    this.bursts.length = 0;
    this.members = [];
  }
}
