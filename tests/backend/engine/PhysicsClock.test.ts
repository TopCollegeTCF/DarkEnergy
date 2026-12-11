import { describe, expect, it, vi } from 'vitest';
import { FIXED_STEP_MS, MAX_STEPS_PER_FRAME, PhysicsClock } from '../../../src/backend/engine/core/PhysicsClock';

describe('PhysicsClock', () => {
  it('делает один шаг на один фиксированный интервал', () => {
    const clock = new PhysicsClock();
    const onStep = vi.fn();

    clock.step(FIXED_STEP_MS, onStep);

    expect(onStep).toHaveBeenCalledTimes(1);
    expect(clock.steps).toBe(1);
  });

  it('сохраняет остаток между кадрами и отдаёт его как интерполяцию', () => {
    const clock = new PhysicsClock();
    const onStep = vi.fn();

    clock.step(10, onStep);
    expect(clock.interpolation).toBeCloseTo(10 / FIXED_STEP_MS);
    clock.step(10, onStep);

    expect(onStep).toHaveBeenCalledTimes(1);
    expect(clock.interpolation).toBeCloseTo((20 - FIXED_STEP_MS) / FIXED_STEP_MS);
  });

  it('нумерует шаги подряд — это время для replay', () => {
    const clock = new PhysicsClock();
    const steps: number[] = [];
    clock.step(FIXED_STEP_MS * 3 + 1, (index) => steps.push(index));
    clock.step(FIXED_STEP_MS, (index) => steps.push(index));
    expect(steps).toEqual([0, 1, 2, 3]);
    expect(clock.stepIndex).toBe(4);
  });

  it('ограничивает число шагов на кадр', () => {
    const clock = new PhysicsClock();
    const onStep = vi.fn();

    clock.step(1000, onStep);

    expect(onStep).toHaveBeenCalledTimes(MAX_STEPS_PER_FRAME);
  });

  it('сбрасывает аккумулятор', () => {
    const clock = new PhysicsClock();
    const onStep = vi.fn();

    clock.step(FIXED_STEP_MS / 2, onStep);
    clock.reset();
    clock.step(FIXED_STEP_MS / 2, onStep);

    expect(onStep).not.toHaveBeenCalled();
  });
});
