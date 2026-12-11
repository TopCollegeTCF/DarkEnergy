import Phaser from 'phaser';
import type { Clony } from '../entities/Clony';
import {
  GARDEN_ROBOT_DIAMETER, GARDEN_SATELLITE_DIAMETER, satelliteOrbitRadius,
} from '../game/flightCeiling';
import type { Level } from '../levels/schema';
import type { CameraMotion } from './ForestAtmosphere';
import { GlassSurface } from './GlassDuo';
import { paintEclipsePanels } from './EclipseCity';
import { drawGardenDecks, makeGardenPortalGlow, drawTurbineHazardMarkers } from './GardenStructures';

const clamp01 = (n: number) => Math.min(1, Math.max(0, n));

/** Paints only character art at display resolution; the team engine owns its bodies. */
export class GardenPresentation {
  private readonly shells = new Map<Clony, GlassSurface>();
  private readonly satellite: GlassSurface;
  private refreshAt = 0;
  private refreshCursor = 0;
  private orbit = -0.75;
  private readonly camera: Phaser.Cameras.Scene2D.Camera;
  private readonly ctx: CanvasRenderingContext2D;
  private readonly screenPoint = new Phaser.Math.Vector2();
  private members: readonly Clony[] = [];

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly backdrop: HTMLCanvasElement,
    private readonly overlay: HTMLCanvasElement,
    private readonly level: Level,
  ) {
    this.camera = scene.cameras.main;
    const ctx = overlay.getContext('2d');
    if (!ctx) throw new Error('Glass overlay needs Canvas 2D.');
    this.ctx = ctx;
    this.satellite = new GlassSurface(scene.textures, 'satellite');
    const eclipseCity = level.id === 'level-02';
    if (eclipseCity) paintEclipsePanels(scene, level.platforms);
    else drawGardenDecks(scene, level.platforms);
    makeGardenPortalGlow(scene, level.portal, false);
    if (eclipseCity) drawTurbineHazardMarkers(scene, level.hazards);
    scene.game.events.on(Phaser.Core.Events.POST_RENDER, this.paint, this);
  }

  update(members: readonly Clony[], delta: number, playing: boolean): void {
    this.members = members;
    const leader = members[0];
    const camera = this.camera;
    if (leader && playing) this.orbit += Math.min(delta, 50) * 0.0031;

    const motion: CameraMotion = {
      travel: clamp01(camera.worldView.x / Math.max(1, this.level.width - camera.worldView.width)),
      height: leader ? clamp01(leader.y / this.level.height) : 0.5,
      frozen: !playing,
      style: this.level.id === 'level-02' ? 'turbines' : undefined,
    };
    this.scene.game.events.emit('atmosphere:frame', motion);

    for (const member of members) {
      if (!this.shells.has(member)) {
        this.shells.set(member, new GlassSurface(this.scene.textures, 'robot'));
        member.image.setAlpha(0);
      }
    }
  }

  private paint(): void {
    const { ctx, overlay, camera, backdrop, members } = this;
    const game = this.scene.game;
    const frame = game.canvas.getBoundingClientRect();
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
    if (!members.length) return;

    const sx = frame.width * dpr / Math.max(1, this.scene.scale.gameSize.width);
    const sy = frame.height * dpr / Math.max(1, this.scene.scale.gameSize.height);
    const ox = (frame.left - area.left) * dpr;
    const oy = (frame.top - area.top) * dpr;
    const refresh = this.scene.time.now >= this.refreshAt;
    if (refresh) this.refreshAt = this.scene.time.now + 30;
    const leader = members[0];
    const extras = members.length - 1;
    const start = extras ? this.refreshCursor % extras : 0;
    if (refresh && extras) this.refreshCursor += Math.min(extras, 5);
    const render = (shell: GlassSurface, wx: number, wy: number, size: number, optics: boolean) => {
      // Phaser has already calculated the render matrix, including camera follow, zoom and shake.
      const { matrix } = camera as unknown as { matrix: Phaser.GameObjects.Components.TransformMatrix };
      const screen = matrix.transformPoint(wx - camera.scrollX, wy - camera.scrollY, this.screenPoint);
      const x = ox + screen.x * sx;
      const y = oy + screen.y * sy;
      const w = size * camera.zoom * sx;
      const h = size * camera.zoom * sy;
      if (x + w / 2 < 0 || y + h / 2 < 0 || x - w / 2 > width || y - h / 2 > height) return;
      if (optics) {
        shell.reflect(backdrop, x * backdrop.width / width, y * backdrop.height / height,
          Math.max(w * backdrop.width / width, h * backdrop.height / height));
      }
      shell.paint(ctx, x, y, w, h);
    };

    for (let i = 0; i < members.length; i++) {
      const member = members[i];
      const optics = refresh && (i === 0 || (i - 1 - start + extras) % extras < 5);
      render(this.shells.get(member)!, member.x, member.y, GARDEN_ROBOT_DIAMETER * member.state.size, optics);
    }
    const radius = satelliteOrbitRadius(leader.state.size);
    render(this.satellite, leader.x + Math.cos(this.orbit) * radius,
      leader.y + Math.sin(this.orbit) * radius, GARDEN_SATELLITE_DIAMETER, refresh);
  }

  destroy(): void {
    this.scene.game.events.off(Phaser.Core.Events.POST_RENDER, this.paint, this);
    this.ctx.clearRect(0, 0, this.overlay.width, this.overlay.height);
    this.shells.clear();
    this.members = [];
  }
}
