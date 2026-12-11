import { describe, expect, it } from 'vitest';
import { ReplayRecorder } from '../../../src/backend/engine/core/Replay';
import { Rng } from '../../../src/backend/engine/core/Rng';

describe('Rng', () => {
  it('даёт одинаковую последовательность для одного seed', () => {
    const a = new Rng(12345);
    const b = new Rng(12345);

    const first = Array.from({ length: 8 }, () => a.next());
    const second = Array.from({ length: 8 }, () => b.next());

    expect(first).toEqual(second);
    expect(new Set(first).size).toBeGreaterThan(1);
  });

  it('не возвращает отрицательные значения в range', () => {
    const rng = new Rng(7);
    for (let i = 0; i < 100; i++) {
      const value = rng.range(-8, 8);
      expect(value).toBeGreaterThanOrEqual(-8);
      expect(value).toBeLessThan(8);
    }
  });
});

describe('ReplayRecorder', () => {
  it('сохраняет события в порядке записи', () => {
    let now = 0;
    const recorder = new ReplayRecorder(() => now);

    recorder.record('down');
    now = 120;
    recorder.record('up');

    expect(recorder.export('level-01', 99)).toEqual({
      levelId: 'level-01',
      seed: 99,
      events: [
        { t: 0, action: 'down' },
        { t: 120, action: 'up' },
      ],
    });
  });

  it('экспортирует копию и очищается по reset', () => {
    const recorder = new ReplayRecorder(() => 42);
    recorder.record('down');

    const exported = recorder.export('level-01', 1);
    exported.events.push({ t: 100, action: 'up' });

    expect(recorder.count).toBe(1);
    recorder.reset();
    expect(recorder.count).toBe(0);
  });
});
