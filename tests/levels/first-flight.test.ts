import { describe, expect, it } from 'vitest';
import data from '../../src/levels/data/level-01.json';
import { firstFlightCue } from '../../src/frontend/ui/firstFlight';
import { LevelSchema } from '../../src/levels/schema';

const level = LevelSchema.parse(data);
describe('first flight route', () => {
  it('gives a hazard-free opening and shows each cue ahead of its obstacle', () => {
    const firstHazard = Math.min(...level.hazards.map(({x, width}) => x - (width ?? 40) / 2));
    expect(firstHazard - level.spawn.x).toBeGreaterThan(900);
    expect(firstFlightCue(740)).toBeUndefined();
    expect(firstFlightCue(760)).toBe('climb');
    expect(firstFlightCue(1590)).toBe('drop');
    expect(firstFlightCue(2660)).toBe('gate');
    expect(firstFlightCue(3700)).toBeUndefined();
  });

  it('leaves room to glide through the gate and reach the portal from the floor', () => {
    const egg = level.eggs.find((item) => item.id === 'egg-3')!;
    const upper = level.platforms.find((p) => p.x === egg.x && p.y < egg.y)!;
    const bottomSpikes = level.hazards.find((h) => h.x === egg.x && h.y > egg.y)!;
    expect(egg.y - (upper.y + upper.height / 2)).toBeGreaterThan(65);
    expect(bottomSpikes.y - (bottomSpikes.height ?? 0) / 2 - egg.y).toBeGreaterThan(65);
    const floor = level.platforms[0]!;
    expect(Math.abs(level.portal.y - (floor.y - floor.height / 2 - 14))).toBeLessThan(30);
  });
});
