import { describe, expect, it } from 'vitest';
import { GameLoop } from '../../../src/backend/engine/core/GameLoop';
import { FIXED_STEP_MS } from '../../../src/backend/engine/core/PhysicsClock';
import { initPhysics, PhysicsWorld } from '../../../src/backend/engine/core/physics/PhysicsWorld';

function recordingLoop() {
  const calls: string[] = [];
  const alphas: number[] = [];
  const loop = new GameLoop({
    beginStep: (step) => calls.push(`begin:${step}`),
    fixedUpdate: (_ms, step) => calls.push(`fixed:${step}`),
    endStep: (step) => calls.push(`end:${step}`),
    update: (_delta, alpha) => { calls.push('update'); alphas.push(alpha); },
    render: () => calls.push('render'),
  }, () => 0, () => undefined);
  return { loop, calls, alphas };
}

describe('GameLoop', () => {
  it('на 120 Гц делает шаг через кадр и интерполирует между ними', () => {
    const { loop, calls, alphas } = recordingLoop();
    loop.advance(FIXED_STEP_MS / 2);
    loop.advance(FIXED_STEP_MS / 2);
    expect(calls.filter((c) => c.startsWith('fixed')).length).toBe(1);
    expect(alphas[0]).toBeCloseTo(0.5);
    expect(alphas[1]).toBeCloseTo(0);
  });

  it('порядок внутри кадра: шаги → update → render', () => {
    const { loop, calls } = recordingLoop();
    loop.advance(FIXED_STEP_MS * 2 + 1);
    expect(calls).toEqual(['begin:0', 'fixed:0', 'end:0', 'begin:1', 'fixed:1', 'end:1', 'update', 'render']);
  });

  it('вызывает подписчиков postRender после рендера', () => {
    const { loop, calls } = recordingLoop();
    const off = loop.onPostRender(() => calls.push('post'));
    loop.advance(1);
    off();
    loop.advance(1);
    expect(calls.filter((c) => c === 'post').length).toBe(1);
    expect(calls.indexOf('post')).toBe(calls.indexOf('render') + 1);
  });

  it('масштабирует физику и игровую анимацию, но не размер фиксированного шага', () => {
    const steps: number[] = [];
    let updated = 0;
    const loop = new GameLoop({
      beginStep: () => {},
      fixedUpdate: (stepMs) => steps.push(stepMs),
      endStep: () => {},
      update: (delta) => { updated += delta; },
      render: () => {},
    });
    loop.setTimeScale(0.5);
    for (let frame = 0; frame < 60; frame++) loop.advance(1000 / 60);
    expect(steps).toHaveLength(30);
    expect(steps.every(step => step === FIXED_STEP_MS)).toBe(true);
    expect(updated).toBeCloseTo(500);
    loop.setTimeScale(1.4);
    for (let frame = 0; frame < 60; frame++) loop.advance(1000 / 60);
    expect(steps).toHaveLength(114);
    expect(updated).toBeCloseTo(1900);
  });

  it('одинаково считает траекторию Rapier на 60, 120 и 144 Гц', async () => {
    await initPhysics();
    function fly(hz: number) {
      const world = new PhysicsWorld({ gravityY: 1000 });
      const sphere = world.addDynamicBall(140, 206, 14, { label: 'probe', membership: 1, filter: 1 });
      const points: number[][] = [];
      try {
        const loop = new GameLoop({
          beginStep: () => {},
          fixedUpdate: (stepMs, step) => {
            if (step % 17 === 0) sphere.applyImpulse(0, -325 * sphere.mass);
            world.step(stepMs / 1000);
            points.push([sphere.x, sphere.y, sphere.vx, sphere.vy]);
          },
          endStep: () => {},
          update: () => {},
          render: () => {},
        });
        for (let frame = 0; frame < 2 * hz; frame++) loop.advance(1000 / hz);
        return points;
      } finally {
        world.destroy();
      }
    }
    const reference = fly(60);
    expect(reference).toHaveLength(120);
    expect(fly(120)).toEqual(reference);
    expect(fly(144)).toEqual(reference);
  });

});
