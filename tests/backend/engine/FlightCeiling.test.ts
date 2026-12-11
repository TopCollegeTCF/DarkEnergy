import { describe, expect, it } from 'vitest';
import { GARDEN_ROBOT_DIAMETER, GARDEN_SATELLITE_DIAMETER, limitUpwardMotion, minFlightCenterY, satelliteOrbitRadius } from '../../../src/game/flightCeiling';

describe('flight ceiling', () => {
  it('cancels upward velocity without bouncing or changing the horizontal flight', () => {
    const y = minFlightCenterY(1, true);
    expect(limitUpwardMotion(-40, -11, 1, true)).toEqual({ y, velocityY: 0 });
    expect(limitUpwardMotion(y, -3, 1, true)).toEqual({ y, velocityY: 0 });
  });

  it('lets the player release and fall back down', () => {
    const y = minFlightCenterY(1, true);
    expect(limitUpwardMotion(y, 3, 1, true)).toBeNull();
    expect(limitUpwardMotion(y + 1, -3, 1, true)).toBeNull();
  });

  it('leaves room for the entire reflected pair at different scales', () => {
    for (const scale of [0.55, 1, 2.5]) {
      const y = minFlightCenterY(scale, true);
      expect(y - GARDEN_ROBOT_DIAMETER * scale / 2).toBeGreaterThanOrEqual(7);
      expect(y - satelliteOrbitRadius(scale) - GARDEN_SATELLITE_DIAMETER / 2).toBeGreaterThanOrEqual(7);
    }
  });
});
