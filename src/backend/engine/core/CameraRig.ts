import { frameLerp, lerp } from './math';
import type { Camera } from './render/Camera';

/** Следит за видимой позой ведущего клона, слегка отдаляясь при разлёте стаи. */
export class CameraRig {
  private readonly anchor = { x: 0, y: 0 };
  private zoom = 1;

  constructor(private readonly camera: Camera) {
    camera.zoom = 1;
    // At spawn and at the exit the view may extend beyond the level geometry.
    // The world stays unchanged; the surrounding background fills the frame.
    camera.clearBounds();
    camera.clearDeadzone();
    camera.followOffset.x = 0;
    camera.followOffset.y = 0;
  }

  start(x: number, y: number): void {
    this.anchor.x = x;
    this.anchor.y = y;
    this.camera.startFollow(this.anchor);
  }

  followPlayer(x: number, y: number): void {
    this.anchor.x = x;
    this.anchor.y = y;
    // Use this frame's interpolated pose for the world and the glass/parallax layers.
    this.camera.snapToTarget();
  }

  updateZoom(deltaMs: number, spread: number): void {
    const camera = this.camera;
    const desiredZoom = spread > 260 ? 0.85 : 1;
    this.zoom = lerp(this.zoom, desiredZoom, frameLerp(0.03, deltaMs));
    if (Math.abs(camera.zoom - this.zoom) > 0.002) camera.zoom = this.zoom;
  }

  shake(duration = 120, intensity = 0.004): void {
    this.camera.shake(duration, intensity);
  }
}
