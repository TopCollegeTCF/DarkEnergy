import { describe, expect, it } from 'vitest';
import { canFly, nextRoute, formatFlightTime } from '../../../src/frontend/ui/navigation';
describe('shell navigation', () => {
  const ids = ['dawn','dusk','night'];
  it('only unlocks the sequence after finishing the previous route', () => {
    expect(canFly(ids,new Set(),'dawn')).toBe(true);
    expect(canFly(ids,new Set(),'dusk')).toBe(false);
    expect(canFly(ids,new Set(['dawn']),'dusk')).toBe(true);
    expect(canFly(ids,new Set(['dawn']),'night')).toBe(false);
    expect(canFly(ids,new Set(['dawn']),'unknown')).toBe(false);
  });
  it('never fabricates the next level', () => {
    expect(nextRoute(ids,'dawn')).toBe('dusk');
    expect(nextRoute(ids,'night')).toBeUndefined();
    expect(nextRoute(ids,'unknown')).toBeUndefined();
  });
  it('formats the elapsed time', () => expect(formatFlightTime(64000)).toBe('1:04'));
});
