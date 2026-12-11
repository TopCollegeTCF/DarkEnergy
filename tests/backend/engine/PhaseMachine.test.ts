import { describe, expect, it, vi } from 'vitest';
import { PhaseMachine } from '../../../src/backend/engine/core/PhaseMachine';

describe('PhaseMachine', () => {
  it('стартует в заданной фазе', () => {
    const machine = new PhaseMachine<'playing' | 'dying'>('playing');
    expect(machine.phase).toBe('playing');
    expect(machine.is('playing')).toBe(true);
  });

  it('не вызывает onChange при повторном переходе в ту же фазу', () => {
    const onChange = vi.fn();
    const machine = new PhaseMachine<'playing' | 'complete'>('playing', onChange);

    expect(machine.set('playing')).toBe(false);
    expect(onChange).not.toHaveBeenCalled();
  });

  it('передаёт следующую и предыдущую фазу в onChange', () => {
    const onChange = vi.fn();
    const machine = new PhaseMachine<'playing' | 'dying' | 'complete'>('playing', onChange);

    expect(machine.set('dying')).toBe(true);
    expect(machine.phase).toBe('dying');
    expect(onChange).toHaveBeenCalledWith('dying', 'playing');

    expect(machine.set('complete')).toBe(true);
    expect(onChange).toHaveBeenCalledWith('complete', 'dying');
  });
});
