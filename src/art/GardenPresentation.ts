import type Phaser from 'phaser';
import type { Clony } from '../entities/Clony';
import type { Level } from '../levels/schema';
import type { CameraMotion } from './ForestAtmosphere';
import { GlassSurface } from './GlassDuo';
import { drawGardenDecks, makeGardenPortalGlow } from './GardenStructures';

const clamp01 = (n: number) => Math.min(1, Math.max(0, n));

/** Draws above the stock body images without changing any Matter bodies or forces. */
export class GardenPresentation {
  private readonly shells = new Map<Clony, GlassSurface>();
  private readonly satellite: GlassSurface;
  private refreshAt = 0;
  private refreshCursor = 0;
  private orbit = -0.75;
  private readonly camera: Phaser.Cameras.Scene2D.Camera;

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly canvas: HTMLCanvasElement,
    private readonly level: Level,
  ) {
    this.camera = scene.cameras.main;
    drawGardenDecks(scene, level.platforms);
    makeGardenPortalGlow(scene, level.portal);
    this.satellite = new GlassSurface(scene, 'satellite', 12);
    this.satellite.image.setVisible(false);
  }

  update(members: readonly Clony[], delta: number, playing: boolean): void {
    const leader = members[0];
    const camera = this.camera;
    if (leader && playing) this.orbit += Math.min(delta, 50) * 0.0031;

    const motion: CameraMotion = {
      travel: clamp01(camera.worldView.x / Math.max(1, this.level.width - camera.worldView.width)),
      height: leader ? clamp01(leader.y / this.level.height) : 0.5,
      frozen: !playing,
    };
    this.scene.game.events.emit('atmosphere:frame', motion);

    for (const member of members) {
      let shell = this.shells.get(member);
      if (!shell) {
        shell = new GlassSurface(this.scene, 'robot', 10);
        this.shells.set(member, shell);
        // Keep the underlying image active and its Matter shape, scale and visibility intact.
        member.image.setAlpha(0);
      }
      shell.image.setVisible(true);
      shell.place(member.x, member.y, 43 * member.state.size);
    }
    for (const [member, shell] of this.shells) {
      if (!member.image.visible) shell.image.setVisible(false);
    }

    this.satellite.image.setVisible(Boolean(leader));
    if (leader) {
      const radius = 44 * Math.max(1, leader.state.size);
      this.satellite.place(
        leader.x + Math.cos(this.orbit) * radius,
        leader.y + Math.sin(this.orbit) * radius,
        21,
      );
    }

    // Always update the visible duo. On a large swarm spread the other reflections over frames.
    if (!leader || this.scene.time.now < this.refreshAt) return;
    this.refreshAt = this.scene.time.now + 30;
    this.shells.get(leader)?.render(this.canvas, camera);
    this.satellite.render(this.canvas, camera);
    const extras = members.length - 1;
    for (let i = 0; i < Math.min(extras, 5); i++) {
      const other = members[1 + (this.refreshCursor++ % extras)];
      this.shells.get(other)?.render(this.canvas, camera);
    }
  }

  destroy(): void {
    for (const shell of this.shells.values()) shell.destroy();
    this.shells.clear();
    this.satellite.destroy();
  }
}
