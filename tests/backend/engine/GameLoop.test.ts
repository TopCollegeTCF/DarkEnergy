import { describe, expect, it } from 'vitest';
import { GameLoop } from '../../../src/backend/engine/core/GameLoop';
import { FIXED_STEP_MS } from '../../../src/backend/engine/core/PhysicsClock';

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
});
