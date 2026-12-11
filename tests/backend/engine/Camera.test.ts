import { describe, expect, it } from 'vitest';
import { Camera } from '../../../src/backend/engine/core/render/Camera';

const FRAME = 1000 / 60;

describe('Camera', () => {
  it('переводит мир в экран и обратно с учётом zoom и параллакса', () => {
    const camera = new Camera(960, 540);
    camera.scrollX = 400;
    camera.zoom = 0.85;
    const screen = camera.worldToScreen(900, 300);
    const world = camera.screenToWorld(screen.x, screen.y);
    expect(world.x).toBeCloseTo(900);
    expect(world.y).toBeCloseTo(300);
    // factor 0 — слой неподвижен относительно экрана при zoom = 1.
    camera.zoom = 1;
    expect(camera.worldToScreen(10, 20, 0)).toEqual({ x: 10, y: 20 });
  });

  it('не выходит за границы уровня', () => {
    const camera = new Camera(960, 540);
    camera.setBounds(0, 0, 3200, 540);
    camera.startFollow({ x: 10, y: 100 });
    expect(camera.scrollX).toBe(0);
    camera.startFollow({ x: 5000, y: 100 });
    expect(camera.scrollX).toBe(3200 - 960);
    expect(camera.scrollY).toBe(0);
  });

  it('с zoom < 1 показывает больше мира, но остаётся в границах', () => {
    const camera = new Camera(960, 540);
    camera.setBounds(0, 0, 3200, 540);
    camera.zoom = 0.85;
    camera.startFollow({ x: 0, y: 0 });
    expect(camera.worldView.x).toBeCloseTo(0);
  });

  it('мёртвая зона гасит мелкие движения цели', () => {
    const camera = new Camera(960, 540);
    const target = { x: 480, y: 270 };
    camera.setDeadzone(80, 60);
    camera.startFollow(target, 0.1);
    target.y += 20;
    camera.update(FRAME);
    expect(camera.scrollY).toBe(0);
    target.y += 200;
    camera.update(FRAME);
    expect(camera.scrollY).toBeGreaterThan(0);
  });

  it('сглаживание не зависит от частоты кадров', () => {
    const at60 = new Camera(960, 540);
    const at120 = new Camera(960, 540);
    const a = { x: 480, y: 270 };
    const b = { x: 480, y: 270 };
    at60.startFollow(a, 0.1);
    at120.startFollow(b, 0.1);
    a.x = b.x = 1480;
    for (let i = 0; i < 60; i++) at60.update(FRAME);
    for (let i = 0; i < 120; i++) at120.update(FRAME / 2);
    expect(at120.scrollX).toBeCloseTo(at60.scrollX, 3);
  });

  it('тряска затухает и возвращает камеру на место', () => {
    let i = 0;
    const camera = new Camera(960, 540, () => (i++ % 2 ? 0.9 : 0.1));
    camera.shake(50, 0.01);
    camera.update(FRAME);
    expect(camera.shakeOffset.x).not.toBe(0);
    for (let k = 0; k < 5; k++) camera.update(FRAME);
    expect(camera.shakeOffset).toEqual({ x: 0, y: 0 });
  });
});
