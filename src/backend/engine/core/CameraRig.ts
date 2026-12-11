import type { Camera } from './render/Camera';

/** Следит за ведущим клоном по горизонтали; уровень остаётся на одной высоте. */
export class CameraRig {
  private readonly anchor: { x: number; y: number };

  constructor(private readonly camera: Camera, levelHeight: number) {
    this.anchor = { x: 0, y: levelHeight / 2 };
    camera.zoom = 1;
    // At spawn and at the exit the view may extend beyond the level geometry.
    // The world stays unchanged; the surrounding background fills the frame.
    camera.clearBounds();
    camera.clearDeadzone();
    camera.followOffset.x = 0;
    camera.followOffset.y = 0;
    camera.shakeOffset.y = 0;
  }

  start(x: number): void {
    this.anchor.x = x;
    this.camera.startFollow(this.anchor);
  }

  followPlayer(x: number): void {
    this.anchor.x = x;
    // Use this frame's interpolated pose for the world and the glass/parallax layers.
    this.camera.snapToTarget();
  }

  shake(duration = 120, intensity = 0.004): void {
    this.camera.shake(duration, intensity, 0);
  }
}
