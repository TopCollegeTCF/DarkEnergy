import Phaser from 'phaser';
import { VIEW_HEIGHT, VIEW_WIDTH } from '../game/constants';

/** Камера: следует за центроидом стаи, смотрит вперёд по скорости и слегка отдаляется при разлёте. */
export class CameraRig {
  private readonly camera: Phaser.Cameras.Scene2D.Camera;
  private readonly anchor: Phaser.GameObjects.Zone;
  private offsetX: number;
  private zoom = 1;

  constructor(scene: Phaser.Scene, width: number, height: number) {
    this.camera = scene.cameras.main;
    this.offsetX = this.camera.width * 0.12;
    this.camera.setBounds(0, 0, width, height);
    // Мёртвая зона по вертикали: мелкие взмахи не дёргают камеру.
    this.camera.setDeadzone(VIEW_WIDTH * 0.08, VIEW_HEIGHT * 0.12);

    // Невидимый якорь: камера следует за ним, а мы сами задаём центроид стаи.
    this.anchor = scene.add.zone(0, 0, 1, 1);
    this.camera.startFollow(this.anchor, false, 0.1, 0.1, this.offsetX, 0);
  }

  followCentroid(x: number, y: number): void {
    this.anchor.setPosition(x, y);
  }

  update(velocityX: number, spread: number): void {
    this.camera.setDeadzone(this.camera.width * 0.08, VIEW_HEIGHT * 0.12);
    const desiredOffset = Phaser.Math.Clamp(
      this.camera.width * 0.12 + velocityX * 8,
      0,
      this.camera.width * 0.35,
    );
    this.offsetX = Phaser.Math.Linear(this.offsetX, desiredOffset, 0.04);
    this.camera.setFollowOffset(this.offsetX, 0);

    const desiredZoom = spread > 260 ? 0.85 : 1;
    this.zoom = Phaser.Math.Linear(this.zoom, desiredZoom, 0.03);
    if (Math.abs(this.camera.zoom - this.zoom) > 0.002) {
      this.camera.setZoom(this.zoom);
    }
  }

  shake(duration = 120, intensity = 0.004): void {
    this.camera.shake(duration, intensity);
  }
}
