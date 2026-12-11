import level01 from './data/level-01.json';
import level02 from './data/level-02.json';
import level03 from './data/level-03.json';
import level04 from './data/level-04.json';
import { LevelSchema, type Level, type PowerUpType, type HazardType } from './schema';

const RAW_LEVELS: Record<string, unknown> = {
  'level-01': level01,
  'level-02': level02,
  'level-03': level03,
  'level-04': level04,
};

const parsedLevels = Object.entries(RAW_LEVELS).map(([file, raw]) => {
  try {
    return { file, level: LevelSchema.parse(raw) };
  } catch (error) {
    const details = error instanceof Error && 'issues' in error
      ? (error as { issues: Array<{ path: PropertyKey[]; message: string }> }).issues
          .map((issue) => `${issue.path.join('.') || '<root>'}: ${issue.message}`).join('; ')
      : String(error);
    throw new Error(`Ошибка уровня ${file}: ${details}`);
  }
});

const seenIds = new Set<string>();
const seenOrders = new Set<number>();
for (const { file, level } of parsedLevels) {
  if (seenIds.has(level.id)) throw new Error(`Ошибка уровня ${file}: id уровня "${level.id}" уже используется`);
  if (seenOrders.has(level.order)) throw new Error(`Ошибка уровня ${file}: order ${level.order} уже используется`);
  seenIds.add(level.id);
  seenOrders.add(level.order);
}

export const LEVEL_IDS = parsedLevels
  .sort((a, b) => a.level.order - b.level.order)
  .map(({ level }) => level.id);

export interface RuntimeLevel extends Level {
  width: number;
  theme: Level['palette'];
  platforms: Array<{ x: number; y: number; width: number; height: number }>;
  hazards: Array<{ type: HazardType; x: number; y: number; width?: number; height?: number }>;
  powerups: Array<{ type: PowerUpType; x: number; y: number }>;
  eggs: Array<{ id: string; label: string; x: number; y: number }>;
}

export function loadLevel(id: string): RuntimeLevel {
  const entry = parsedLevels.find(({ level }) => level.id === id);
  if (!entry) throw new Error(`Неизвестный уровень: ${id}`);

  const level = entry.level;
  const platforms = level.terrain.map(({ points }) => {
    const xs = points.map((point) => point.x);
    const ys = points.map((point) => point.y);
    const left = Math.min(...xs);
    const right = Math.max(...xs);
    const top = Math.min(...ys);
    const bottom = Math.max(...ys);
    return { x: (left + right) / 2, y: (top + bottom) / 2, width: right - left, height: bottom - top };
  });

  return {
    ...level,
    width: level.length,
    theme: level.palette,
    platforms,
    hazards: level.objects.filter((item) => item.type === 'hazard').map((item) => ({
      type: item.hazard, x: item.x, y: item.y, width: item.width, height: item.height,
    })),
    powerups: level.objects.filter((item) => item.type === 'powerup' || item.type === 'time-sphere').map((item) => ({
      type: item.type === 'time-sphere' ? item.effect : item.powerup, x: item.x, y: item.y,
    })),
    eggs: level.objects.filter((item) => item.type === 'egg').map((item) => ({
      id: item.id, label: item.label, x: item.x, y: item.y,
    })),
  };
}
