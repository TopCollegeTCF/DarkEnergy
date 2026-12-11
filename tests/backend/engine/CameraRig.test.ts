import { describe, expect, it } from 'vitest';
import { CameraRig } from '../../../src/backend/engine/core/CameraRig';
import { Camera } from '../../../src/backend/engine/core/render/Camera';

const frame = 1000 / 60;

describe('horizontal player camera', () => {
  it('centers the lead ball horizontally and frames the whole level vertically at spawn', () => {
    const camera = new Camera(960, 540);
    camera.setBounds(0, 0, 4600, 540);
    camera.setDeadzone(80, 60);
    camera.followOffset.x = 120;
    const rig = new CameraRig(camera, 540);
    rig.start(140);
    expect(camera.worldToScreen(140, 206)).toEqual({ x: 480, y: 206 });
    expect(camera.worldView.x).toBeLessThan(0);
    expect(camera.worldView.y).toBe(0);
  });

  it('tracks only x, including after resizing or approaching the portal', () => {
    const camera = new Camera(960, 540);
    const rig = new CameraRig(camera, 540);
    rig.start(140);
    for (const [x, y] of [[150, 210], [167, 63], [450, 470], [4380, 270]] as const) {
      rig.followPlayer(x);
      camera.update(frame);
      expect(camera.worldToScreen(x, y)).toEqual({ x: 480, y });
    }
    camera.setView(250, 540);
    rig.followPlayer(4380.25);
    expect(camera.zoom).toBe(1);
    expect(camera.worldToScreen(4380.25, 270.5)).toEqual({ x: 125, y: 270.5 });
  });

  it('allows horizontal impact shake but leaves the vertical view unchanged', () => {
    const camera = new Camera(960, 540, () => 0.9);
    const rig = new CameraRig(camera, 540);
    rig.start(140);
    rig.shake();
    camera.update(frame);
    expect(camera.shakeOffset.x).toBeGreaterThan(0);
    expect(camera.shakeOffset.y).toBe(0);
    expect(camera.centerY).toBe(270);
    expect(camera.worldView.y).toBe(0);
  });
});
