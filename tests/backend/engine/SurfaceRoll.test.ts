import { describe, expect, it } from 'vitest';
import { rollSpeed, supportingNormal } from '../../../src/backend/engine/core/SurfaceRoll';

describe('rolling across a solid surface', () => {
  const floor = { x: 0, y: -1 };
  const stationary = { x: 0, y: 0 };
  const clone = { collisionFilter: { category: 2 } };
  const terrain = { collisionFilter: { category: 4 } };
  function contact(normal: { x: number; y: number }, isSensor = false, isActive = true, other = terrain) {
    return { isActive, isSensor, collision: { parentA: other, parentB: clone, normal } };
  }

  it('uses the right support orientation for either order of the pair', () => {
    expect(supportingNormal([contact({ x: 0, y: 1 })], clone, 4)).toMatchObject({ y: -1 });
    const reverse = { isActive: true, isSensor: false, collision: { parentA: clone, parentB: terrain, normal: floor } };
    expect(supportingNormal([reverse], clone, 4)).toMatchObject({ y: -1 });
  });

  it('ignores portal sensors, wall sides, ceilings, and ended contacts', () => {
    expect(supportingNormal([
      contact({ x: 0, y: 1 }, true),
      contact({ x: 0, y: 1 }, false, false),
      contact({ x: 1, y: 0 }),
      contact({ x: 0, y: -1 }),
      contact({ x: 0, y: 1 }, false, true, { collisionFilter: { category: 1 } }),
    ], clone, 4)).toBeUndefined();
  });

  it('uses tangential velocity and rolls slower at the same speed when enlarged', () => {
    const speed = { x: 5, y: 7 };
    expect(rollSpeed(0, speed, 14, floor)).toBeCloseTo(5 / 14 * 0.6);
    expect(rollSpeed(0, speed, 21, floor)).toBeLessThan(rollSpeed(0, speed, 14, floor));
    expect(rollSpeed(0, { x: -5, y: 0 }, 14, floor)).toBeLessThan(0);
  });

  it('keeps spinning after leaving an edge without accelerating in the air', () => {
    expect(rollSpeed(0.35, stationary, 14)).toBeCloseTo(0.35 * 0.97);
    expect(rollSpeed(0, { x: 5, y: 10 }, 14)).toBe(0);
  });
});
