import { describe, expect, it } from 'vitest';
import { hasLeftLevel } from '../../../src/backend/engine/core/LevelEdges';
import { LevelSchema } from '../../../src/game/levels/schema';
import dawn from '../../../src/game/levels/data/level-01.json';
import noon from '../../../src/game/levels/data/level-02.json';
import dusk from '../../../src/game/levels/data/level-03.json';
import night from '../../../src/game/levels/data/level-04.json';

describe('campaign floor past the first and last camera frames', () => {
  for (const raw of [dawn, noon, dusk, night]) {
    it(`${raw.id}: covers the 32:9 view without shifting the surface or the exit boundary`, () => {
      const level = LevelSchema.parse(raw);
      const base = level.platforms.find((platform) => platform.width >= level.width)!;
      const left = base.x - base.width / 2;
      const right = base.x + base.width / 2;
      const halfView = level.height * (32 / 9) / 2;
      expect(left).toBeLessThanOrEqual(level.spawn.x - halfView);
      expect(right).toBeGreaterThanOrEqual(level.width + 28 + halfView);
      expect(base.y - base.height / 2).toBe(level.id === 'level-01' ? 480 : 490);
      expect(base.y + base.height / 2).toBeGreaterThanOrEqual(level.height);
      expect(hasLeftLevel({ x: level.portal.x, y: level.portal.y }, level)).toBe(false);
      expect(hasLeftLevel({ x: level.width + 29, y: level.portal.y }, level)).toBe(true);
    });
  }
});
