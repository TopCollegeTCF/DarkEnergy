import { describe, expect, it } from 'vitest';
import { portalCaptureStrength, portalPull, reachedPortal } from '../../../src/backend/engine/gameplay/portals/pull';
import level from '../../../src/game/levels/data/level-01.json';

describe('pull into the final portal', () => {
  const portal = level.portal;
  const stationary = { x: 0, y: 0 };

  it('places the portal halfway up and near the end of the level', () => {
    expect(portal.y).toBe(level.height / 2);
    expect(portal.x).toBeGreaterThan(level.width * 0.9);
  });

  it('leaves the approach outside the exit corridor unchanged', () => {
    expect(portalPull({ x: portal.x - 176, y: portal.y }, stationary, portal)).toBeNull();
    expect(portalPull({ x: 2800, y: 27 }, stationary, portal)).toBeNull();
  });

  it('ramps up at the same rate from floor to ceiling', () => {
    const x = portal.x - 170;
    const strength = portalCaptureStrength({ x, y: portal.y }, portal);
    expect(strength).toBeGreaterThan(0);
    expect(strength).toBeLessThan(0.02);
    expect(portalCaptureStrength({ x, y: 27 }, portal)).toBe(strength);
    expect(portalCaptureStrength({ x, y: 466 }, portal)).toBe(strength);
    expect(portalCaptureStrength({ x: portal.x - 95, y: 27 }, portal)).toBe(1);
  });

  it('steers down from the ceiling and lifts off the floor', () => {
    expect(portalPull({ x: portal.x - 72, y: 27 }, stationary, portal)!.velocity.y).toBeGreaterThan(0);
    expect(portalPull({ x: portal.x - 72, y: 466 }, stationary, portal)!.velocity.y).toBeLessThan(0);
  });

  it('steers back if a clone is already past the center horizontally', () => {
    expect(portalPull({ x: portal.x + 75, y: 27 }, stationary, portal)!.velocity.x).toBeLessThan(0);
  });

  it('requires reaching the center, not just entering the exit corridor', () => {
    expect(reachedPortal({ x: portal.x - 22, y: portal.y }, portal)).toBe(false);
    expect(reachedPortal({ x: portal.x - 10, y: portal.y + 6 }, portal)).toBe(true);
    expect(portalPull(portal, { x: 5, y: -3 }, portal)).toEqual({ velocity: stationary, strength: 1 });
  });
});
