import { describe, expect, it, vi } from 'vitest';
import { Scheduler } from '../../../src/backend/engine/core/Scheduler';

describe('Scheduler', () => {
  it('вызывает отложенный колбэк в игровом времени', () => {
    const scheduler = new Scheduler();
    const callback = vi.fn();
    scheduler.after(100, callback);
    scheduler.update(60);
    expect(callback).not.toHaveBeenCalled();
    scheduler.update(40);
    expect(callback).toHaveBeenCalledTimes(1);
  });

  it('отменяет таймер', () => {
    const scheduler = new Scheduler();
    const callback = vi.fn();
    scheduler.after(10, callback).cancel();
    scheduler.update(20);
    expect(callback).not.toHaveBeenCalled();
  });

  it('доводит tween до конца и вызывает onComplete', () => {
    const scheduler = new Scheduler();
    const values: number[] = [];
    const done = vi.fn();
    scheduler.tween({ duration: 100, onUpdate: (t) => values.push(t), onComplete: done });
    scheduler.update(50);
    scheduler.update(80);
    expect(values).toEqual([0.5, 1]);
    expect(done).toHaveBeenCalledTimes(1);
  });

  it('chain запускает шаги последовательно', () => {
    const scheduler = new Scheduler();
    const order: string[] = [];
    scheduler.chain([
      { duration: 10, onUpdate: () => order.push('a') },
      { duration: 10, onUpdate: () => order.push('b') },
    ], () => order.push('done'));
    for (let i = 0; i < 4; i++) scheduler.update(10);
    expect(order.indexOf('a')).toBeLessThan(order.indexOf('b'));
    expect(order[order.length - 1]).toBe('done');
  });

  it('clear сбрасывает всё запланированное', () => {
    const scheduler = new Scheduler();
    const callback = vi.fn();
    scheduler.after(1, callback);
    scheduler.clear();
    scheduler.update(10);
    expect(callback).not.toHaveBeenCalled();
  });
});
