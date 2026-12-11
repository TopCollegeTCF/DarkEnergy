import { describe, expect, it } from 'vitest';
import { FIRST_LEVEL_ID, LEVEL_IDS, loadLevel, nextLevelId } from '../../src/levels/loader';

describe('two-level campaign', () => {
  it('only advances to a registered level, with no silent loop at the end', () => {
    expect(FIRST_LEVEL_ID).toBe('level-01');
    expect(LEVEL_IDS).toEqual(['level-01', 'level-02']);
    expect(nextLevelId('level-01')).toBe('level-02');
    expect(nextLevelId('level-02')).toBeUndefined();
    expect(nextLevelId('absent')).toBeUndefined();
    expect(() => loadLevel('toString')).toThrow('Unknown level');
  });

  it('registers a distinct route, three distinct optional eggs and a clear portal approach', () => {
    const level = loadLevel('level-02');
    expect(level.name).toBe('Турбинный каньон');
    expect(level.width).toBeGreaterThan(loadLevel('level-01').width);
    expect(level.eggs).toHaveLength(3);
    expect(new Set(level.eggs.map((egg) => egg.id)).size).toBe(3);
    const inside = (x: number, y: number) => x > 0 && x < level.width && y > 0 && y < level.height;
    const points = [level.spawn, level.portal, ...level.eggs, ...level.hazards, ...level.powerups];
    for (const point of points) {
      expect(inside(point.x, point.y)).toBe(true);
      expect(level.platforms.some((p) => Math.abs(point.x - p.x) < p.width / 2 &&
        Math.abs(point.y - p.y) < p.height / 2)).toBe(false);
    }
    expect(level.portal.x - level.spawn.x).toBeGreaterThan(3000);
  });
});
