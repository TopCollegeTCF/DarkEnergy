import { describe, expect, it } from 'vitest';
import { FlapController } from '../../../src/backend/engine/core/FlapController';
import { Input } from '../../../src/backend/engine/core/input/Input';
import { GAME_BINDINGS, type GameAction } from '../../../src/backend/engine/core/input/actions';
import { ReplayRecorder } from '../../../src/backend/engine/core/Replay';
import { ReplayPlayer } from '../../../src/backend/engine/core/ReplayPlayer';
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

  it('не выходит за границы range', () => {
    const rng = new Rng(7);
    for (let i = 0; i < 100; i++) {
      const value = rng.range(-8, 8);
      expect(value).toBeGreaterThanOrEqual(-8);
      expect(value).toBeLessThan(8);
    }
  });
});

describe('ReplayRecorder', () => {
  it('сохраняет события с номерами шагов', () => {
    let step = 0;
    const recorder = new ReplayRecorder(() => step);

    recorder.record('down');
    step = 7;
    recorder.record('up');

    expect(recorder.export('level-01', 99)).toEqual({
      version: 2,
      levelId: 'level-01',
      seed: 99,
      events: [
        { step: 0, action: 'down' },
        { step: 7, action: 'up' },
      ],
    });
  });

  it('экспортирует копию и очищается по reset', () => {
    const recorder = new ReplayRecorder(() => 42);
    recorder.record('down');

    const exported = recorder.export('level-01', 1);
    exported.events.push({ step: 100, action: 'up' });

    expect(recorder.count).toBe(1);
    recorder.reset();
    expect(recorder.count).toBe(0);
  });
});

/** Прогон N шагов как в GameLoop: beginStep → логика → endStep. */
function simulate(
  steps: number,
  onStep: (step: number, controller: FlapController, input: Input<GameAction>) => void,
): { flaps: number[]; held: number[]; recorder: ReplayRecorder } {
  const input = new Input<GameAction>(GAME_BINDINGS);
  const controller = new FlapController(input);
  let current = 0;
  const recorder = new ReplayRecorder(() => current);
  const flaps: number[] = [];
  const held: number[] = [];
  controller.onFlap = () => {
    flaps.push(current);
    recorder.record('down');
  };
  controller.onHoldEnd = () => recorder.record('up');
  for (current = 0; current < steps; current++) {
    input.beginStep();
    controller.step();
    if (controller.isHolding) held.push(current);
    onStep(current, controller, input);
    input.endStep();
  }
  return { flaps, held, recorder };
}

describe('Replay по шагам', () => {
  it('воспроизводит те же взмахи и удержания, что и живой ввод', () => {
    const live = simulate(120, (step, _controller, input) => {
      // «Живые» события приходят между шагами.
      if (step === 4) input.inject('flap', true, 'key:Space');
      if (step === 30) input.inject('flap', false, 'key:Space');
      if (step === 50) input.inject('flap', true, 'pointer:1');
      if (step === 51) input.inject('flap', false, 'pointer:1');
    });

    const data = live.recorder.export('level-01', 1);
    let player: ReplayPlayer | undefined;
    const replayed = simulate(120, (step, controller) => {
      player ??= new ReplayPlayer(controller, data);
      player.update(step + 1);
    });

    expect(replayed.flaps).toEqual(live.flaps);
    expect(replayed.held).toEqual(live.held);
    expect(live.flaps).toEqual([5, 51]);
  });
});
