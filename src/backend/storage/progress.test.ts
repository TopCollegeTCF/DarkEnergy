import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  getLevelProgress,
  getUnlockedLevelIds,
  isLevelUnlocked,
  loadProgress,
  PROGRESS_VERSION,
  recordLevelCompletion,
  resetProgress,
  saveProgress,
} from './progress';
import { save, setStorageAdapter, type StorageLike, STORAGE_KEYS } from './storage';

function makeAdapter(initial: Record<string, string> = {}) {
  const values = new Map(Object.entries(initial));
  const adapter: StorageLike = {
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, value),
    removeItem: (key) => { values.delete(key); },
  };
  return { adapter, values };
}

const eggIdsInOrder = ['egg-1', 'egg-2', 'egg-3'] as const;

describe('Progress API', () => {
  beforeEach(() => setStorageAdapter(makeAdapter().adapter));
  afterEach(() => {
    setStorageAdapter(undefined);
    vi.restoreAllMocks();
  });

  it('starts with no completed levels and unlocks the first level', () => {
    expect(loadProgress()).toEqual({ version: PROGRESS_VERSION, levels: {} });
    expect(isLevelUnlocked('level-01')).toBe(true);
    expect(getLevelProgress('level-01')).toEqual({ completed: false, eggs: [false, false, false] });
    expect(getLevelProgress('removed-level')).toBeUndefined();
  });

  it('records completion, individual eggs, best time, and opens the next ordered level', () => {
    const { adapter, values } = makeAdapter();
    setStorageAdapter(adapter);

    const result = recordLevelCompletion({
      levelId: 'level-01',
      eggIdsInOrder,
      collectedEggIds: ['egg-1', 'egg-3'],
      elapsedMs: 12000,
    });

    expect(result.levels['level-01']).toEqual({
      completed: true,
      eggs: [true, false, true],
      bestTimeMs: 12000,
    });
    expect(JSON.parse(values.get(STORAGE_KEYS.progress) ?? 'null')).toEqual(result);
    expect(isLevelUnlocked('level-02', ['level-01', 'level-02'])).toBe(true);
    expect(getUnlockedLevelIds(['level-01', 'level-02'])).toEqual(['level-01', 'level-02']);
  });

  it('keeps eggs on replay and never replaces a best time with a slower time', () => {
    recordLevelCompletion({ levelId: 'level-01', eggIdsInOrder, collectedEggIds: ['egg-1'], elapsedMs: 9000 });
    recordLevelCompletion({ levelId: 'level-01', eggIdsInOrder, collectedEggIds: ['egg-2'], elapsedMs: 11000 });

    expect(loadProgress().levels['level-01']).toEqual({
      completed: true,
      eggs: [true, true, false],
      bestTimeMs: 9000,
    });

    recordLevelCompletion({ levelId: 'level-01', eggIdsInOrder, collectedEggIds: [], elapsedMs: 8000 });
    expect(loadProgress().levels['level-01']).toEqual({
      completed: true,
      eggs: [true, true, false],
      bestTimeMs: 8000,
    });
  });

  it('filters deleted level IDs when loading and ignores them when recording', () => {
    const { adapter } = makeAdapter();
    setStorageAdapter(adapter);
    save(STORAGE_KEYS.progress, {
      version: PROGRESS_VERSION,
      levels: {
        'level-01': { completed: true, eggs: [true, false, false] },
        'deleted-level': { completed: true, eggs: [true, true, true], bestTimeMs: 4000 },
      },
    });

    expect(loadProgress().levels).toEqual({
      'level-01': { completed: true, eggs: [true, false, false] },
    });
    expect(recordLevelCompletion({
      levelId: 'deleted-level',
      eggIdsInOrder,
      collectedEggIds: ['egg-1'],
      elapsedMs: 5000,
    }).levels['deleted-level']).toBeUndefined();
  });

  it('resets progress without touching settings or editor data', () => {
    const { adapter, values } = makeAdapter();
    setStorageAdapter(adapter);
    saveProgress({
      version: PROGRESS_VERSION,
      levels: { 'level-01': { completed: true, eggs: [true, true, false], bestTimeMs: 7000 } },
    });
    save(STORAGE_KEYS.settings, { version: 3, enabled: true });
    save(STORAGE_KEYS.editor, { version: 3, drafts: ['draft-a'] });

    resetProgress();

    expect(loadProgress()).toEqual({ version: PROGRESS_VERSION, levels: {} });
    expect(values.has(STORAGE_KEYS.progress)).toBe(false);
    expect(values.has(STORAGE_KEYS.settings)).toBe(true);
    expect(values.has(STORAGE_KEYS.editor)).toBe(true);
  });

  it.each(['v3', 'efka-v1', 'efka-v2', 'legacy-key'])(
    'preserves unlocked routes, timing and egg counts from %s without guessing identities',
    (format) => {
      const legacy = {
        unlocked: ['level-01', 'level-02', 'level-04', 'missing'],
        completed: ['level-01'],
        eggs: { 'level-01': 2 },
        bestTimes: { 'level-01': 12345 },
      };
      const key = format === 'legacy-key' ? 'badland-clone-progress-v1' : STORAGE_KEYS.progress;
      const raw = JSON.stringify(format === 'legacy-key' ? legacy : format === 'v3'
        ? { version: 3, ...legacy }
        : { v: format === 'efka-v1' ? 1 : 2, data: legacy });
      const { adapter, values } = makeAdapter({ [key]: raw });
      setStorageAdapter(adapter);

      const progress = loadProgress();
      expect(progress).toEqual({
        version: PROGRESS_VERSION, legacyUnlocked: ['level-01', 'level-02', 'level-04'],
        levels: { 'level-01': { completed: true, eggs: [false, false, false], legacyEggCount: 2, bestTimeMs: 12345 } },
      });
      expect(getUnlockedLevelIds()).toEqual(['level-01', 'level-02', 'level-04']);
      expect(isLevelUnlocked('level-04')).toBe(true);
      expect(JSON.parse(values.get(STORAGE_KEYS.progress)!)).toEqual(progress);
      if (format === 'legacy-key') expect(values.get(key)).toBe(raw);

      recordLevelCompletion({ levelId: 'level-01', eggIdsInOrder, collectedEggIds: ['egg-3'], elapsedMs: 14000 });
      expect(getLevelProgress('level-01')).toEqual({
        completed: true, eggs: [false, false, true], legacyEggCount: 2, bestTimeMs: 12345,
      });
      recordLevelCompletion({ levelId: 'level-01', eggIdsInOrder, collectedEggIds: ['egg-1'], elapsedMs: 10000 });
      expect(getLevelProgress('level-01')).toEqual({
        completed: true, eggs: [true, false, true], bestTimeMs: 10000,
      });
    },
  );

  it('backs up invalid progress and leaves settings untouched', () => {
    const raw = '{"version":3,"unlocked":null}';
    const { adapter, values } = makeAdapter({ [STORAGE_KEYS.progress]: raw, [STORAGE_KEYS.settings]: 'untouched' });
    setStorageAdapter(adapter);
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    expect(loadProgress()).toEqual({ version: PROGRESS_VERSION, levels: {} });
    expect(values.get(`${STORAGE_KEYS.progress}:backup`)).toBe(raw);
    expect(values.get(STORAGE_KEYS.settings)).toBe('untouched');
  });
});
