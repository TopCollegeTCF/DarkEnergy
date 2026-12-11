import { z } from 'zod';
import { LEVEL_IDS } from '../../game/levels/loader';
import {
  getStorageStatus,
  hasStorageKey,
  load,
  loadLegacy,
  registerMigrations,
  remove,
  save,
  STORAGE_KEYS,
} from './storage';

export const PROGRESS_VERSION = 4;
const LEGACY_KEY = 'badland-clone-progress-v1';
const LegacyProgressSchema = z.object({
  unlocked: z.array(z.string()),
  eggs: z.record(z.string(), z.number().int().nonnegative()),
  completed: z.array(z.string()).optional(),
  bestTimes: z.record(z.string(), z.number().finite().nonnegative()).optional(),
});
const LegacyEnvelope = z.object({ v: z.union([z.literal(1), z.literal(2)]), data: LegacyProgressSchema });

export const EggFlagsSchema = z.tuple([z.boolean(), z.boolean(), z.boolean()]);

const LevelProgressSchema = z.object({
  completed: z.boolean(),
  eggs: EggFlagsSchema,
  legacyEggCount: z.number().int().nonnegative().optional(),
  bestTimeMs: z.number().finite().nonnegative().optional(),
});

const ProgressSchema = z.object({
  version: z.literal(PROGRESS_VERSION),
  levels: z.record(z.string(), LevelProgressSchema),
  legacyUnlocked: z.array(z.string()).optional(),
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

function migrateLegacy(old: z.infer<typeof LegacyProgressSchema>): Progress {
  const completed = new Set(old.completed ?? Object.keys(old.eggs));
  const levels: Progress['levels'] = {};
  for (const id of LEVEL_IDS) {
    const eggCount = old.eggs[id];
    const bestTimeMs = old.bestTimes?.[id];
    if (!completed.has(id) && eggCount === undefined && bestTimeMs === undefined) continue;
    levels[id] = {
      completed: completed.has(id),
      eggs: [false, false, false],
      ...(eggCount === undefined ? {} : { legacyEggCount: eggCount }),
      ...(bestTimeMs === undefined ? {} : { bestTimeMs }),
    };
  }
  return keepCurrentLevels({ version: PROGRESS_VERSION, levels, legacyUnlocked: old.unlocked });
}

registerMigrations(STORAGE_KEYS.progress, {
  currentVersion: PROGRESS_VERSION,
  migrations: { 3: record => migrateLegacy(LegacyProgressSchema.parse(record)) },
});

export interface LevelCompletion {
  levelId: string;
  /** Stable slot order supplied by the level data producer; never infer from egg count. */
  eggIdsInOrder: readonly string[];
  collectedEggIds: readonly string[];
  elapsedMs?: number;
}

function keepCurrentLevels(progress: Progress): Progress {
  const activeIds = new Set(LEVEL_IDS);
  const levels: Record<string, LevelProgress> = {};
  for (const [levelId, levelProgress] of Object.entries(progress.levels)) {
    if (activeIds.has(levelId)) levels[levelId] = levelProgress;
  }
  const legacyUnlocked = [...new Set(progress.legacyUnlocked ?? [])].filter(id => activeIds.has(id));
  return { version: PROGRESS_VERSION, levels, ...(legacyUnlocked.length ? { legacyUnlocked } : {}) };
}

export function loadProgress(): Progress {
  if (hasStorageKey(STORAGE_KEYS.progress)) {
    const stored = load(STORAGE_KEYS.progress, ProgressSchema, DEFAULT_PROGRESS, value => {
      const wrapped = LegacyEnvelope.safeParse(value);
      return wrapped.success ? migrateLegacy(wrapped.data.data) : undefined;
    });
    return keepCurrentLevels(stored);
  }
  if (!hasStorageKey(LEGACY_KEY)) return keepCurrentLevels(DEFAULT_PROGRESS);
  const old = loadLegacy(LEGACY_KEY, LegacyProgressSchema, { unlocked: [], eggs: {} });
  const migrated = migrateLegacy(old);
  saveProgress(migrated);
  return migrated;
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
  const progress = loadProgress();
  return progress.legacyUnlocked?.includes(levelId) === true || (previousLevelId !== undefined && progress.levels[previousLevelId]?.completed === true);
}

export function getUnlockedLevelIds(orderedLevelIds: readonly string[] = LEVEL_IDS, progress = loadProgress()): string[] {
  return orderedLevelIds.filter((levelId, index) => {
    if (index === 0) return true;
    const previousLevelId = orderedLevelIds[index - 1];
    return progress.legacyUnlocked?.includes(levelId) === true || (previousLevelId !== undefined && progress.levels[previousLevelId]?.completed === true);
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
    ...(previous.legacyEggCount === undefined || eggs.filter(Boolean).length >= previous.legacyEggCount
      ? {} : { legacyEggCount: previous.legacyEggCount }),
    ...(bestTimeMs === undefined ? {} : { bestTimeMs }),
  };
  const next: Progress = {
    ...current,
    levels: { ...current.levels, [completion.levelId]: nextLevelProgress },
  };

  // One read/merge/write checkpoint; callers should invoke this after level completion.
  saveProgress(next);
  return next;
}

export function resetProgress(): void {
  remove(STORAGE_KEYS.progress);
  remove(LEGACY_KEY);
}

export function getProgressStorageStatus(): 'persistent' | 'memory' {
  return getStorageStatus();
}
