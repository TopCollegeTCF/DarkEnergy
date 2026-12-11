import { describe, expect, it } from 'vitest';
import { CameraRig } from '../../../src/backend/engine/core/CameraRig';
import { Camera } from '../../../src/backend/engine/core/render/Camera';

const frame = 1000 / 60;

describe('centered player camera', () => {
  it('centers the lead ball at spawn even with bounds and framing from the previous scene', () => {
    const camera = new Camera(960, 540);
    camera.setBounds(0, 0, 4600, 540);
    camera.setDeadzone(80, 60);
    camera.followOffset.x = 120;
    const rig = new CameraRig(camera);
    rig.start(140, 206);
    expect(camera.worldToScreen(140, 206)).toEqual({ x: 480, y: 270 });
    expect(camera.worldView.x).toBeLessThan(0);
    expect(camera.worldView.y).toBeLessThan(0);
  });

  it('tracks the visible pose on both axes with no lag, including after resizing or zooming out', () => {
    const camera = new Camera(960, 540);
    const rig = new CameraRig(camera);
    rig.start(140, 206);
    for (const [x, y] of [[150, 210], [167, 63], [450, 470], [4380, 270]] as const) {
      rig.followPlayer(x, y);
      camera.update(frame);
      expect(camera.worldToScreen(x, y)).toEqual({ x: 480, y: 270 });
    }
    camera.setView(250, 540);
    for (let i = 0; i < 80; i++) rig.updateZoom(frame, 320);
    rig.followPlayer(4380.25, 270.5);
    expect(camera.zoom).toBeLessThan(0.9);
    expect(camera.worldToScreen(4380.25, 270.5)).toEqual({ x: 125, y: 270 });
  });
});
