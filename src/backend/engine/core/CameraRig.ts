import { VIEW_HEIGHT, VIEW_WIDTH } from '../../../app/constants';
import { clamp, frameLerp, lerp } from './math';
import type { Camera } from './render/Camera';

/** Камера: следует за центроидом стаи, сдвигается по скорости и слегка отдаляется при разлёте. */
export class CameraRig {
  private readonly anchor = { x: 0, y: 0 };
  private offsetX: number;
  private zoom = 1;

  constructor(
    private readonly camera: Camera,
    width: number,
    height: number,
  ) {
    this.offsetX = camera.viewWidth * 0.12;
    camera.zoom = 1;
    camera.setBounds(0, 0, width, height);
    // Мёртвая зона по вертикали: мелкие взмахи не дёргают камеру.
    camera.setDeadzone(VIEW_WIDTH * 0.08, VIEW_HEIGHT * 0.12);
    camera.followOffset.x = this.offsetX;
    camera.followOffset.y = 0;
  }

  /** Первый кадр уровня: камера сразу стоит на стае, без пролёта от края. */
  start(x: number, y: number): void {
    this.anchor.x = x;
    this.anchor.y = y;
    this.camera.startFollow(this.anchor, 0.1, 0.1);
  }

  followCentroid(x: number, y: number): void {
    this.anchor.x = x;
    this.anchor.y = y;
  }

  /** velocityX — в пикселях за шаг 60 Гц, как раньше в Matter. */
  update(deltaMs: number, velocityX: number, spread: number): void {
    const camera = this.camera;
    camera.setDeadzone(camera.viewWidth * 0.08, VIEW_HEIGHT * 0.12);
    const desiredOffset = clamp(camera.viewWidth * 0.12 + velocityX * 8, 0, camera.viewWidth * 0.35);
    this.offsetX = lerp(this.offsetX, desiredOffset, frameLerp(0.04, deltaMs));
    camera.followOffset.x = this.offsetX;

    const desiredZoom = spread > 260 ? 0.85 : 1;
    this.zoom = lerp(this.zoom, desiredZoom, frameLerp(0.03, deltaMs));
    if (Math.abs(camera.zoom - this.zoom) > 0.002) camera.zoom = this.zoom;
  }

  shake(duration = 120, intensity = 0.004): void {
    this.camera.shake(duration, intensity);
  }
}
