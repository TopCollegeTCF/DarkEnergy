import level01 from './data/level-01.json';
import { LevelSchema, type Level } from './schema';

/** Реестр уровней. A3 добавляет новые JSON-файлы и регистрирует их здесь. */
const RAW_LEVELS: Record<string, unknown> = {
  'level-01': level01,
};

export const LEVEL_IDS = Object.keys(RAW_LEVELS);

export function loadLevel(id: string): Level {
  const raw = RAW_LEVELS[id];
  if (!raw) {
    throw new Error(`Unknown level: ${id}`);
  }
  return LevelSchema.parse(raw);
}
