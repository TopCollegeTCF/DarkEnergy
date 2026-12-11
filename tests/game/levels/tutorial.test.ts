import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { setStorageAdapter, STORAGE_KEYS, STORAGE_VERSION } from '../../../src/backend/storage/storage';
import { loadSeenFlightHints, rememberFlightHint } from '../../../src/backend/storage/tutorial';
import { approachingFirstBonus } from '../../../src/frontend/ui/firstFlight';
import data from '../../../src/game/levels/data/level-01.json';

const dataByKey = new Map<string, string>();
const adapter = {
  getItem: (key: string) => dataByKey.get(key) ?? null,
  setItem: (key: string, value: string) => { dataByKey.set(key, value); },
  removeItem: (key: string) => { dataByKey.delete(key); },
};

beforeEach(() => {
  dataByKey.clear();
  setStorageAdapter(adapter);
});
afterEach(() => {
  setStorageAdapter(undefined);
  vi.restoreAllMocks();
});

describe('one-time flight hints', () => {
  it('keeps already-seen hints across adapter reloads without touching progress or settings', () => {
    dataByKey.set(STORAGE_KEYS.progress, 'existing progress');
    dataByKey.set(STORAGE_KEYS.settings, 'existing settings');
    expect(rememberFlightHint('flap')).toBe(true);
    expect(rememberFlightHint('hold')).toBe(true);
    setStorageAdapter(adapter);
    expect(rememberFlightHint('flap')).toBe(false);
    expect([...loadSeenFlightHints()]).toEqual(['flap', 'hold']);
    expect(dataByKey.get(STORAGE_KEYS.progress)).toBe('existing progress');
    expect(dataByKey.get(STORAGE_KEYS.settings)).toBe('existing settings');
  });

  it('merges previously stored hints instead of replacing their record', () => {
    dataByKey.set(STORAGE_KEYS.tutorial, JSON.stringify({ version: STORAGE_VERSION, seen: ['bonus'] }));
    expect(rememberFlightHint('climb')).toBe(true);
    expect([...loadSeenFlightHints()]).toEqual(['bonus', 'climb']);
  });

  it('falls back to memory when saving is blocked', () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    setStorageAdapter({ ...adapter, setItem: () => { throw new Error('QuotaExceeded'); } });
    expect(rememberFlightHint('gate')).toBe(true);
    expect(rememberFlightHint('gate')).toBe(false);
    expect(loadSeenFlightHints().has('gate')).toBe(true);
  });

  it('uses the real first bonus location and never shows a cue without a bonus', () => {
    const bonusX = Math.min(...data.powerups.map(({ x }) => x));
    expect(approachingFirstBonus(bonusX - 221, bonusX)).toBe(false);
    expect(approachingFirstBonus(bonusX - 220, bonusX)).toBe(true);
    expect(approachingFirstBonus(bonusX, bonusX)).toBe(true);
    expect(approachingFirstBonus(bonusX + 46, bonusX)).toBe(false);
    expect(approachingFirstBonus(0, undefined)).toBe(false);
  });
});
