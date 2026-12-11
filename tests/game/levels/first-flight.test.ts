import { describe, expect, it } from 'vitest';
import data from '../../../src/game/levels/data/level-01.json';
import { firstFlightCue } from '../../../src/frontend/ui/firstFlight';
import { LevelSchema } from '../../../src/game/levels/schema';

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

  it('leaves room through the final gate and a clear corridor to the centered exit', () => {
    const egg = level.eggs.find((item) => item.id === 'egg-3')!;
    const upper = level.platforms.find((p) => p.x === egg.x && p.y < egg.y)!;
    const bottomSpikes = level.hazards.find((h) => h.x === egg.x && h.y > egg.y)!;
    expect(egg.y - (upper.y + upper.height / 2)).toBeGreaterThan(65);
    expect(bottomSpikes.y - (bottomSpikes.height ?? 0) / 2 - egg.y).toBeGreaterThan(65);
    const [floor, ...obstacles] = level.platforms;
    const corridor = level.portal.x - 175;
    expect(level.portal.y).toBe(level.height / 2);
    expect(floor!.y - floor!.height / 2 - level.portal.y).toBeGreaterThan(14);
    expect(obstacles.every(p => p.x + p.width / 2 < corridor)).toBe(true);
    expect(level.hazards.every(h => h.x + (h.width ?? 40) / 2 < corridor)).toBe(true);
  });
});
