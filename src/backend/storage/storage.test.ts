import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { z } from 'zod';
import {
  getStorageStatus,
  load,
  registerMigrations,
  remove,
  save,
  setStorageAdapter,
  STORAGE_KEYS,
  type StorageLike,
} from './storage';
import { loadProgress, saveProgress } from './progress';
import { loadSettings, saveSettings } from './settings';

const RecordSchema = z.object({ version: z.literal(3), value: z.number() });
const Defaults = { version: 3 as const, value: 0 };

function makeAdapter(initial: Record<string, string> = {}) {
  const values = new Map(Object.entries(initial));
  const adapter: StorageLike = {
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, value),
    removeItem: (key) => { values.delete(key); },
  };
  return { adapter, values };
}

describe('storage wrapper', () => {
  beforeEach(() => setStorageAdapter(makeAdapter().adapter));
  afterEach(() => {
    setStorageAdapter(undefined);
    vi.restoreAllMocks();
  });

  it('returns defaults for missing data and reads a saved record', () => {
    const { adapter, values } = makeAdapter();
    setStorageAdapter(adapter);

    expect(load('test:data', RecordSchema, Defaults)).toEqual(Defaults);
    expect(getStorageStatus()).toBe('persistent');
    save('test:data', { version: 3, value: 42 });
    expect(load('test:data', RecordSchema, Defaults)).toEqual({ version: 3, value: 42 });
    expect(JSON.parse(values.get('test:data') ?? 'null')).toEqual({ version: 3, value: 42 });
  });

  it('backs up invalid JSON, warns, and returns defaults', () => {
    const { adapter, values } = makeAdapter({ 'test:data': '{invalid' });
    setStorageAdapter(adapter);
    const warning = vi.spyOn(console, 'warn').mockImplementation(() => undefined);

    expect(load('test:data', RecordSchema, Defaults)).toEqual(Defaults);
    expect(values.get('test:data:backup')).toBe('{invalid');
    expect(warning).toHaveBeenCalled();
  });

  it('backs up valid JSON that fails the current Zod schema', () => {
    const raw = JSON.stringify({ version: 3, value: 'wrong' });
    const { adapter, values } = makeAdapter({ 'test:data': raw });
    setStorageAdapter(adapter);

    expect(load('test:data', RecordSchema, Defaults)).toEqual(Defaults);
    expect(values.get('test:data:backup')).toBe(raw);
  });

  it('keeps progress, settings, and editor records isolated', () => {
    const corruptProgress = '{broken';
    const { adapter, values } = makeAdapter({
      'darkenergy:progress': corruptProgress,
      'darkenergy:settings': JSON.stringify({ version: 3, value: 2 }),
      'darkenergy:editor': JSON.stringify({ version: 3, value: 3 }),
    });
    setStorageAdapter(adapter);

    expect(load('darkenergy:progress', RecordSchema, Defaults)).toEqual(Defaults);
    expect(load('darkenergy:settings', RecordSchema, Defaults)).toEqual({ version: 3, value: 2 });
    expect(load('darkenergy:editor', RecordSchema, Defaults)).toEqual({ version: 3, value: 3 });
    expect(values.get('darkenergy:progress:backup')).toBe(corruptProgress);
  });

  it('runs migrations v1→v2→v3 and saves the migrated record', () => {
    const raw = JSON.stringify({ version: 1, value: 1 });
    const { adapter, values } = makeAdapter({ 'test:migrate': raw });
    setStorageAdapter(adapter);
    registerMigrations('test:migrate', {
      currentVersion: 3,
      migrations: {
        1: (record) => ({ ...record, value: Number(record.value) + 1 }),
        2: (record) => ({ ...record, value: Number(record.value) + 1 }),
      },
    });

    expect(load('test:migrate', RecordSchema, Defaults)).toEqual({ version: 3, value: 3 });
    expect(JSON.parse(values.get('test:migrate') ?? 'null')).toEqual({ version: 3, value: 3 });
  });

  it('backs up unknown versions and versions with a missing migration', () => {
    const unknown = JSON.stringify({ version: 4, value: 9 });
    const unmigratable = JSON.stringify({ version: 1, value: 9 });
    const { adapter, values } = makeAdapter({ 'test:future': unknown, 'test:old': unmigratable });
    setStorageAdapter(adapter);
    registerMigrations('test:old', { currentVersion: 3, migrations: {} });

    expect(load('test:future', RecordSchema, Defaults)).toEqual(Defaults);
    expect(load('test:old', RecordSchema, Defaults)).toEqual(Defaults);
    expect(values.get('test:future:backup')).toBe(unknown);
    expect(values.get('test:old:backup')).toBe(unmigratable);
  });

  it('uses memory after getItem throws without hiding another key', () => {
    const persistent = makeAdapter({ 'test:settings': JSON.stringify({ version: 3, value: 2 }) });
    const adapter: StorageLike = {
      getItem: (key) => {
        if (key === 'test:data') throw new Error('blocked');
        return persistent.adapter.getItem(key);
      },
      setItem: (key, value) => persistent.adapter.setItem(key, value),
      removeItem: (key) => persistent.adapter.removeItem(key),
    };
    setStorageAdapter(adapter);
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);

    expect(load('test:data', RecordSchema, Defaults)).toEqual(Defaults);
    save('test:data', { version: 3, value: 8 });
    expect(load('test:data', RecordSchema, Defaults)).toEqual({ version: 3, value: 8 });
    expect(load('test:settings', RecordSchema, Defaults)).toEqual({ version: 3, value: 2 });
    expect(getStorageStatus()).toBe('memory');
  });

  it('keeps a quota-failed key in memory without hiding other keys', () => {
    const persistent = makeAdapter({
      'test:progress': JSON.stringify({ version: 3, value: 1 }),
      'test:settings': JSON.stringify({ version: 3, value: 2 }),
    });
    const adapter: StorageLike = {
      getItem: persistent.adapter.getItem,
      setItem: (key, value) => {
        if (key === 'test:progress') throw new Error('QuotaExceededError');
        persistent.adapter.setItem(key, value);
      },
      removeItem: persistent.adapter.removeItem,
    };
    setStorageAdapter(adapter);
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);

    save('test:progress', { version: 3, value: 7 });
    expect(load('test:progress', RecordSchema, Defaults)).toEqual({ version: 3, value: 7 });
    expect(load('test:settings', RecordSchema, Defaults)).toEqual({ version: 3, value: 2 });
    expect(getStorageStatus()).toBe('memory');
    expect(persistent.values.get('test:progress')).toBe(JSON.stringify({ version: 3, value: 1 }));
  });

  it('does not throw when writing a corrupt-record backup fails', () => {
    setStorageAdapter({
      getItem: (key) => key === 'test:data' ? '{broken' : null,
      setItem: (key) => { if (key.endsWith(':backup')) throw new Error('quota'); },
      removeItem: () => undefined,
    });
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);

    expect(() => load('test:data', RecordSchema, Defaults)).not.toThrow();
    expect(getStorageStatus()).toBe('memory');
  });

  it('handles JSON.stringify failures without throwing', () => {
    const cyclic: { version: number; value: number; self?: unknown } = { version: 3, value: 1 };
    cyclic.self = cyclic;
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);

    expect(() => save('test:cyclic', cyclic)).not.toThrow();
    expect(load('test:cyclic', RecordSchema, Defaults)).toEqual(Defaults);
  });

  it('handles removeItem failures without hiding another key', () => {
    const persistent = makeAdapter({ 'test:settings': JSON.stringify({ version: 3, value: 4 }) });
    setStorageAdapter({
      getItem: persistent.adapter.getItem,
      setItem: () => undefined,
      removeItem: (key) => { if (key === 'test:data') throw new Error('blocked'); },
    });
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);

    expect(() => remove('test:data')).not.toThrow();
    expect(load('test:settings', RecordSchema, Defaults)).toEqual({ version: 3, value: 4 });
    expect(getStorageStatus()).toBe('memory');
  });

  it('falls back to memory when obtaining window.localStorage throws', () => {
    const descriptor = Object.getOwnPropertyDescriptor(globalThis, 'window');
    Object.defineProperty(globalThis, 'window', {
      configurable: true,
      get: () => { throw new Error('privacy mode'); },
    });
    setStorageAdapter(undefined);
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);

    try {
      expect(load('test:data', RecordSchema, Defaults)).toEqual(Defaults);
      save('test:data', { version: 3, value: 5 });
      expect(load('test:data', RecordSchema, Defaults)).toEqual({ version: 3, value: 5 });
      expect(getStorageStatus()).toBe('memory');
    } finally {
      if (descriptor) Object.defineProperty(globalThis, 'window', descriptor);
      else Reflect.deleteProperty(globalThis, 'window');
    }
  });

  it('validates legacy progress and leaves its old key intact', () => {
    const legacy = JSON.stringify({ unlocked: ['level-01'], eggs: { 'level-01': 2 } });
    const { adapter, values } = makeAdapter({ 'badland-clone-progress-v1': legacy });
    setStorageAdapter(adapter);

    expect(loadProgress()).toEqual({ unlocked: ['level-01'], eggs: { 'level-01': 2 } });
    saveProgress({ unlocked: ['level-01'], eggs: { 'level-01': 2 } });
    expect(JSON.parse(values.get('darkenergy:progress') ?? 'null')).toEqual({
      unlocked: ['level-01'],
      eggs: { 'level-01': 2 },
      version: 3,
    });
    expect(values.get('badland-clone-progress-v1')).toBe(legacy);
  });
});

describe('integrated storage', () => {
  afterEach(() => {
    setStorageAdapter(undefined);
    vi.restoreAllMocks();
  });

  it('migrates the Efka envelope in place without losing unlocked levels or eggs', () => {
    const progress = { unlocked: ['level-01', 'level-02'], eggs: { 'level-01': 3 } };
    const { adapter, values } = makeAdapter({
      [STORAGE_KEYS.progress]: JSON.stringify({ v: 2, savedAt: 0, data: progress }),
    });
    setStorageAdapter(adapter);
    expect(loadProgress()).toEqual(progress);
    expect(JSON.parse(values.get(STORAGE_KEYS.progress)!)).toEqual({ ...progress, version: 3 });
  });

  it('keeps new time and completion records through a fresh adapter', () => {
    const progress = {
      unlocked: ['level-01', 'level-02'], completed: ['level-01'],
      eggs: { 'level-01': 3 }, bestTimes: { 'level-01': 14283.33 },
    };
    const { adapter, values } = makeAdapter();
    setStorageAdapter(adapter);
    saveProgress(progress);
    setStorageAdapter(makeAdapter(Object.fromEntries(values)).adapter);
    expect(loadProgress()).toEqual(progress);
  });

  it('persists settings independently and defaults invalid values', () => {
    const { adapter, values } = makeAdapter();
    setStorageAdapter(adapter);
    expect(loadSettings()).toEqual({ language: 'ru', tips: true });
    saveSettings({ language: 'en', tips: false });
    expect(loadSettings()).toEqual({ language: 'en', tips: false });
    expect(values.has(STORAGE_KEYS.progress)).toBe(false);
    values.set(STORAGE_KEYS.settings, '{"version":3,"language":"xx","tips":false}');
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    expect(loadSettings()).toEqual({ language: 'ru', tips: true });
    expect(values.has(STORAGE_KEYS.settings + ':backup')).toBe(true);
  });
});
