import { describe, expect, it } from 'vitest';
import { portalCaptureStrength, portalPull, reachedPortal } from '../../../src/backend/engine/gameplay/portals/pull';

describe('pull into the final portal', () => {
  const portal = { x: 3060, y: 390 };
  const stationary = { x: 0, y: 0 };

  it('does not affect the rest of the route or a clone passing well above the portal', () => {
    expect(portalPull({ x: 2850, y: 390 }, stationary, portal)).toBeNull();
    expect(portalPull({ x: 3060, y: 27 }, stationary, portal)).toBeNull();
  });

  it('starts gently and pulls towards the center more strongly as the clone approaches', () => {
    const outer = portalPull({ x: 2890, y: 390 }, stationary, portal)!;
    const nearer = portalPull({ x: 2980, y: 390 }, stationary, portal)!;
    expect(outer.strength).toBeGreaterThan(0);
    expect(outer.strength).toBeLessThan(0.01);
    expect(nearer.velocity.x).toBeGreaterThan(outer.velocity.x);
  });

  it('pulls from above, from below, and after passing the center horizontally', () => {
    expect(portalPull({ x: 3060, y: 304 }, stationary, portal)!.velocity.y).toBeGreaterThan(0);
    expect(portalPull({ x: 3060, y: 460 }, stationary, portal)!.velocity.y).toBeLessThan(0);
    expect(portalPull({ x: 3120, y: 390 }, stationary, portal)!.velocity.x).toBeLessThan(0);
  });

  it('allows full control outside and softens input as the clone is captured', () => {
    expect(portalCaptureStrength({ x: 2884, y: 390 }, portal)).toBe(0);
    expect(portalCaptureStrength({ x: 2995, y: 390 }, portal)).toBeLessThan(1);
    expect(portalCaptureStrength({ x: 3060, y: 376 }, portal)).toBe(1);
  });

  it('does not clear the level on contact with just the rim', () => {
    expect(reachedPortal({ x: 3038, y: 390 }, portal)).toBe(false);
    expect(reachedPortal({ x: 3050, y: 396 }, portal)).toBe(true);
    expect(portalPull(portal, stationary, portal)).toBeNull();
  });
});
