import level01 from './data/level-01.json';
import level02 from './data/level-02.json';
import { LevelSchema, type Level } from './schema';

/** Ordered campaign registry, shared by the entry scene and the result transition. */
const RAW_LEVELS: ReadonlyMap<string, unknown> = new Map([
  ['level-01', level01],
  ['level-02', level02],
]);

export const LEVEL_IDS: readonly string[] = Object.freeze([...RAW_LEVELS.keys()]);
export const FIRST_LEVEL_ID = LEVEL_IDS[0];

export function nextLevelId(id: string): string | undefined {
  const index = LEVEL_IDS.indexOf(id);
  return index < 0 ? undefined : LEVEL_IDS[index + 1];
}

export function loadLevel(id: string): Level {
  if (!RAW_LEVELS.has(id)) throw new Error('Unknown level: ' + id);
  const level = LevelSchema.parse(RAW_LEVELS.get(id));
  if (level.id !== id) throw new Error('Level id does not match registry: ' + id);
  return level;
}
