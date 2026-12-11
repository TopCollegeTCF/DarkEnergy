import { describe, expect, it } from 'vitest';
import { isLethalHazard } from '../../../src/backend/engine/gameplay/hazards';
import { applyPowerUp, createCloneState } from '../../../src/backend/engine/state/CloneState';

describe('hazard damage and swarm effects', () => {
  it('keeps saws lethal without protection, even with other bonuses', () => {
    const state = createCloneState();
    applyPowerUp(state, 'size-up');
    applyPowerUp(state, 'roll-ccw');
    expect(isLethalHazard('hazard:saw', state)).toBe(true);
    expect(isLethalHazard('powerup:sticky', state)).toBe(false);
  });

  it.each(['sticky', 'bouncy'] as const)('protects against saws with %s but not against other hazards', (bonus) => {
    const state = createCloneState();
    applyPowerUp(state, bonus);
    applyPowerUp(state, 'roll-cw');
    expect(isLethalHazard('hazard:saw', state)).toBe(false);
    expect(isLethalHazard('hazard:mine', state)).toBe(true);
    expect(isLethalHazard('hazard:spike', state)).toBe(true);
    expect(isLethalHazard('hazard:saw', createCloneState())).toBe(true);
  });

  it('keeps saw protection when the last pickup switches sticky to bounce or back', () => {
    const state = createCloneState();
    applyPowerUp(state, 'sticky');
    applyPowerUp(state, 'bouncy');
    expect(state.sticky).toBe(false);
    expect(isLethalHazard('hazard:saw', state)).toBe(false);
    applyPowerUp(state, 'sticky');
    expect(state.bouncy).toBe(false);
    expect(isLethalHazard('hazard:saw', state)).toBe(false);
  });
});
