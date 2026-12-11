import { z } from 'zod';
import { LEVEL_IDS } from '../../game/levels/loader';
import {
  getStorageStatus,
  load,
  registerMigrations,
  remove,
  save,
  STORAGE_KEYS,
} from './storage';

export const PROGRESS_VERSION = 4;

export const EggFlagsSchema = z.tuple([z.boolean(), z.boolean(), z.boolean()]);

const LevelProgressSchema = z.object({
  completed: z.boolean(),
  eggs: EggFlagsSchema,
  bestTimeMs: z.number().finite().nonnegative().optional(),
});

const ProgressSchema = z.object({
  version: z.literal(PROGRESS_VERSION),
  levels: z.record(z.string(), LevelProgressSchema),
});

export type EggFlags = z.infer<typeof EggFlagsSchema>;
export type LevelProgress = z.infer<typeof LevelProgressSchema>;
export type Progress = z.infer<typeof ProgressSchema>;

const DEFAULT_PROGRESS: Progress = {
  version: PROGRESS_VERSION,
  levels: {},
};

const EMPTY_LEVEL_PROGRESS: LevelProgress = {
  completed: false,
  eggs: [false, false, false],
};

// v3 stored `unlocked` and egg counts. It cannot be converted to completion
// flags or individual egg IDs without inventing progress, so preserve it via backup.
registerMigrations(STORAGE_KEYS.progress, {
  currentVersion: PROGRESS_VERSION,
  migrations: {},
});

export interface LevelCompletion {
  levelId: string;
  /** Stable slot order supplied by the level data producer; never infer from egg count. */
  eggIdsInOrder: readonly [string, string, string];
  collectedEggIds: readonly string[];
  elapsedMs?: number;
}

function keepCurrentLevels(progress: Progress): Progress {
  const activeIds = new Set(LEVEL_IDS);
  const levels: Record<string, LevelProgress> = {};
  for (const [levelId, levelProgress] of Object.entries(progress.levels)) {
    if (activeIds.has(levelId)) levels[levelId] = levelProgress;
  }
  return { version: PROGRESS_VERSION, levels };
}

export function loadProgress(): Progress {
  const stored = load(STORAGE_KEYS.progress, ProgressSchema, DEFAULT_PROGRESS);
  return keepCurrentLevels(stored);
}

export function saveProgress(progress: Progress): void {
  const validated = ProgressSchema.safeParse(progress);
  if (!validated.success) {
    try {
      console.warn('[progress] Не удалось сохранить: данные не проходят схему прогресса.', validated.error);
    } catch {
      // Logging must not interrupt the game.
    }
    return;
  }
  save(STORAGE_KEYS.progress, keepCurrentLevels(validated.data));
}

export function getLevelProgress(levelId: string): LevelProgress | undefined {
  if (!LEVEL_IDS.includes(levelId)) return undefined;
  return loadProgress().levels[levelId] ?? {
    completed: EMPTY_LEVEL_PROGRESS.completed,
    eggs: [...EMPTY_LEVEL_PROGRESS.eggs],
  };
}

export function isLevelUnlocked(
  levelId: string,
  orderedLevelIds: readonly string[] = LEVEL_IDS,
): boolean {
  const index = orderedLevelIds.indexOf(levelId);
  if (index < 0) return false;
  if (index === 0) return true;

  const previousLevelId = orderedLevelIds[index - 1];
  return loadProgress().levels[previousLevelId]?.completed === true;
}

export function getUnlockedLevelIds(orderedLevelIds: readonly string[] = LEVEL_IDS): string[] {
  const progress = loadProgress();
  return orderedLevelIds.filter((levelId, index) => {
    if (index === 0) return true;
    const previousLevelId = orderedLevelIds[index - 1];
    return progress.levels[previousLevelId]?.completed === true;
  });
}

function hasValidEggOrder(eggIds: readonly string[]): eggIds is readonly [string, string, string] {
  return eggIds.length === 3
    && eggIds.every((eggId) => typeof eggId === 'string' && eggId.trim().length > 0)
    && new Set(eggIds).size === 3;
}

export function recordLevelCompletion(completion: LevelCompletion): Progress {
  const current = loadProgress();
  if (!LEVEL_IDS.includes(completion.levelId) || !hasValidEggOrder(completion.eggIdsInOrder)) {
    return current;
  }

  const collectedEggIds = new Set(completion.collectedEggIds);
  const [eggId0, eggId1, eggId2] = completion.eggIdsInOrder;
  const earnedEggs: EggFlags = [
    collectedEggIds.has(eggId0),
    collectedEggIds.has(eggId1),
    collectedEggIds.has(eggId2),
  ];
  const previous = current.levels[completion.levelId] ?? EMPTY_LEVEL_PROGRESS;
  const eggs: EggFlags = [
    previous.eggs[0] || earnedEggs[0],
    previous.eggs[1] || earnedEggs[1],
    previous.eggs[2] || earnedEggs[2],
  ];

  const elapsedMs = completion.elapsedMs;
  const validElapsedMs = typeof elapsedMs === 'number'
    && Number.isFinite(elapsedMs)
    && elapsedMs >= 0
    ? elapsedMs
    : undefined;
  const bestTimeMs = validElapsedMs === undefined
    ? previous.bestTimeMs
    : previous.bestTimeMs === undefined
      ? validElapsedMs
      : Math.min(previous.bestTimeMs, validElapsedMs);

  const nextLevelProgress: LevelProgress = {
    completed: true,
    eggs,
    ...(bestTimeMs === undefined ? {} : { bestTimeMs }),
  };
  const next: Progress = {
    version: PROGRESS_VERSION,
    levels: { ...current.levels, [completion.levelId]: nextLevelProgress },
  };

  // One read/merge/write checkpoint; callers should invoke this after level completion.
  saveProgress(next);
  return next;
}

export function resetProgress(): void {
  remove(STORAGE_KEYS.progress);
}

export function getProgressStorageStatus(): 'persistent' | 'memory' {
  return getStorageStatus();
}
