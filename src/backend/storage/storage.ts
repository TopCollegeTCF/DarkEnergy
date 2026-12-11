import { z } from 'zod';

export const STORAGE_KEYS = {
  progress: 'darkenergy:progress',
  settings: 'darkenergy:settings',
  editor: 'darkenergy:editor',
  tutorial: 'darkenergy:tutorial',
} as const;

export const STORAGE_VERSION = 3;

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export type StorageStatus = 'persistent' | 'memory';
export type StorageMigration = (record: Readonly<Record<string, unknown>>) => unknown;

export interface StorageMigrationConfig {
  currentVersion: number;
  /** Each migration changes one version, e.g. 1: v1→v2 and 2: v2→v3. */
  migrations: Readonly<Record<number, StorageMigration>>;
}

const RecordSchema = z.record(z.string(), z.unknown());
const VersionSchema = z.number().int().positive();
const memory = new Map<string, string>();
const memoryOnlyKeys = new Set<string>();
const migrationsByKey = new Map<string, StorageMigrationConfig>();

let injectedAdapter: StorageLike | undefined;
let memoryOnlySession = false;

function warn(message: string, error?: unknown): void {
  try {
    if (error === undefined) console.warn(`[storage] ${message}`);
    else console.warn(`[storage] ${message}`, error);
  } catch {
    // Logging must not interrupt the game.
  }
}

function enterMemoryMode(message: string, error?: unknown): void {
  memoryOnlySession = true;
  warn(message, error);
}

function getPersistentAdapter(): StorageLike | null {
  if (memoryOnlySession) return null;
  if (injectedAdapter) return injectedAdapter;

  try {
    if (typeof window === 'undefined') return null;
    return window.localStorage;
  } catch (error) {
    enterMemoryMode('localStorage недоступен; сохранение будет временным.', error);
    return null;
  }
}

function readRawValue(key: string): string | null {
  if (memory.has(key)) return memory.get(key) ?? null;
  if (memoryOnlySession || memoryOnlyKeys.has(key)) return null;

  const adapter = getPersistentAdapter();
  if (!adapter) {
    memoryOnlySession = true;
    return memory.get(key) ?? null;
  }

  try {
    const value = adapter.getItem(key);
    if (value === null || typeof value === 'string') return value;
    memoryOnlyKeys.add(key);
    warn(`Хранилище вернуло некорректное значение для «${key}»; включено временное хранение для ключа.`);
  } catch (error) {
    memoryOnlyKeys.add(key);
    warn(`Не удалось прочитать «${key}»; включено временное хранение для ключа.`, error);
  }
  return memory.get(key) ?? null;
}

function writeRawValue(key: string, value: string): void {
  if (memoryOnlySession || memoryOnlyKeys.has(key)) {
    memory.set(key, value);
    return;
  }

  const adapter = getPersistentAdapter();
  if (!adapter) {
    memoryOnlySession = true;
    memory.set(key, value);
    return;
  }

  try {
    adapter.setItem(key, value);
    memory.delete(key);
  } catch (error) {
    // Keep a quota failure local to this key so other data areas remain readable.
    memoryOnlyKeys.add(key);
    memory.set(key, value);
    warn(`Не удалось записать «${key}»; значение доступно только до закрытия вкладки.`, error);
  }
}

function removeRawValue(key: string): void {
  memory.delete(key);
  if (memoryOnlySession) return;

  const adapter = getPersistentAdapter();
  if (!adapter) {
    memoryOnlySession = true;
    return;
  }

  try {
    adapter.removeItem(key);
    memoryOnlyKeys.delete(key);
  } catch (error) {
    // The memory-only tombstone prevents this tab from reading the old value again.
    memoryOnlyKeys.add(key);
    warn(`Не удалось удалить «${key}» из постоянного хранилища; удаление действует только в этой вкладке.`, error);
  }
}

function parseVersionedRecord(value: unknown): (Record<string, unknown> & { version: number }) | null {
  const object = RecordSchema.safeParse(value);
  if (!object.success) return null;

  const version = VersionSchema.safeParse(object.data.version);
  if (!version.success) return null;

  return { ...object.data, version: version.data };
}

function currentVersionFor(key: string, fallbackVersion: number): number {
  return migrationsByKey.get(key)?.currentVersion ?? fallbackVersion;
}

function validatedDefaults<T>(schema: z.ZodType<T>, defaults: T): T {
  try {
    const parsed = schema.safeParse(defaults);
    if (parsed.success) return parsed.data;
    warn('Переданные значения по умолчанию не проходят схему.');
  } catch (error) {
    warn('Не удалось проверить значения по умолчанию.', error);
  }
  return defaults;
}

function backupAndReturnDefaults<T>(
  key: string,
  raw: string,
  defaults: T,
  reason: string,
  error?: unknown,
): T {
  warn(`Запись «${key}» повреждена (${reason}); использованы значения по умолчанию.`, error);
  writeRawValue(`${key}:backup`, raw);
  return defaults;
}

/** Load a versioned record, run its migration chain, then validate the current shape with Zod. */
export function load<T extends { version: number }>(
  key: string,
  schema: z.ZodType<T>,
  defaults: T,
  normalizeLegacy?: (value: unknown) => unknown | undefined,
): T {
  const safeDefaults = validatedDefaults(schema, defaults);
  const raw = readRawValue(key);
  if (raw === null) return safeDefaults;

  let parsedJson: unknown;
  try {
    parsedJson = JSON.parse(raw);
  } catch (error) {
    return backupAndReturnDefaults(key, raw, safeDefaults, 'ошибка JSON.parse', error);
  }

  let normalized: unknown;
  try {
    normalized = normalizeLegacy?.(parsedJson);
  } catch (error) {
    return backupAndReturnDefaults(key, raw, safeDefaults, 'ошибка чтения старого формата', error);
  }
  const parsedRecord = parseVersionedRecord(normalized ?? parsedJson);
  if (!parsedRecord) {
    return backupAndReturnDefaults(key, raw, safeDefaults, 'нет корректного поля version');
  }

  const targetVersion = currentVersionFor(key, safeDefaults.version);
  let record: Record<string, unknown> & { version: number } = parsedRecord;
  let migrated = normalized !== undefined;

  if (record.version > targetVersion) {
    return backupAndReturnDefaults(key, raw, safeDefaults, `неизвестная версия ${record.version}`);
  }

  while (record.version < targetVersion) {
    const version = record.version;
    const migration = migrationsByKey.get(key)?.migrations[version];
    if (!migration) {
      return backupAndReturnDefaults(key, raw, safeDefaults, `нет миграции v${version} → v${version + 1}`);
    }

    try {
      const result = RecordSchema.safeParse(migration(record));
      if (!result.success) {
        return backupAndReturnDefaults(key, raw, safeDefaults, `ошибка миграции v${version} → v${version + 1}`);
      }
      record = { ...result.data, version: version + 1 };
      migrated = true;
    } catch (error) {
      return backupAndReturnDefaults(key, raw, safeDefaults, `ошибка миграции v${version} → v${version + 1}`, error);
    }
  }

  try {
    const result = schema.safeParse(record);
    if (!result.success) {
      return backupAndReturnDefaults(key, raw, safeDefaults, 'текущая Zod-схема не совпала', result.error);
    }
    if (migrated) save(key, result.data);
    return result.data;
  } catch (error) {
    return backupAndReturnDefaults(key, raw, safeDefaults, 'ошибка проверки текущей Zod-схемой', error);
  }
}

/** Safely read a known pre-wrapper format while preserving its original key and shape. */
export function loadLegacy<T>(key: string, schema: z.ZodType<T>, defaults: T): T {
  const safeDefaults = validatedDefaults(schema, defaults);
  const raw = readRawValue(key);
  if (raw === null) return safeDefaults;

  let parsedJson: unknown;
  try {
    parsedJson = JSON.parse(raw);
  } catch (error) {
    return backupAndReturnDefaults(key, raw, safeDefaults, 'ошибка JSON.parse', error);
  }

  try {
    const result = schema.safeParse(parsedJson);
    if (!result.success) {
      return backupAndReturnDefaults(key, raw, safeDefaults, 'текущая Zod-схема не совпала', result.error);
    }
    return result.data;
  } catch (error) {
    return backupAndReturnDefaults(key, raw, safeDefaults, 'ошибка проверки legacy Zod-схемой', error);
  }
}

/** Save a current versioned record. Domain validation happens when the record is loaded. */
export function save<T extends { version: number }>(key: string, data: T): void {
  const record = parseVersionedRecord(data);
  if (!record) {
    warn(`Не удалось сохранить «${key}»: запись должна содержать положительную целую version.`);
    return;
  }

  const targetVersion = currentVersionFor(key, record.version);
  if (record.version !== targetVersion) {
    warn(`Не удалось сохранить «${key}»: ожидалась версия ${targetVersion}, получена ${record.version}.`);
    return;
  }

  try {
    const serialized = JSON.stringify(record);
    if (typeof serialized !== 'string') {
      warn(`Не удалось сериализовать «${key}».`);
      return;
    }
    writeRawValue(key, serialized);
  } catch (error) {
    warn(`Не удалось сериализовать «${key}».`, error);
  }
}

/** Register one key's sequential version migrations. */
export function registerMigrations(key: string, config: StorageMigrationConfig): void {
  if (!Number.isInteger(config.currentVersion) || config.currentVersion < 1) {
    warn(`Некорректная целевая версия миграций для «${key}».`);
    migrationsByKey.delete(key);
    return;
  }
  migrationsByKey.set(key, config);
}

/** Remove only the specified key; other areas and backup keys are not touched. */
export function remove(key: string): void {
  removeRawValue(key);
}

/** Exposes persistent versus tab-memory status for Settings UI. */
export function getStorageStatus(): StorageStatus {
  if (memoryOnlySession || memoryOnlyKeys.size > 0) return 'memory';
  return getPersistentAdapter() ? 'persistent' : 'memory';
}

/** Adapter injection for Vitest. Passing undefined restores the browser adapter. */
export function setStorageAdapter(adapter: StorageLike | undefined): void {
  injectedAdapter = adapter;
  memory.clear();
  memoryOnlyKeys.clear();
  memoryOnlySession = false;
}

/** Checks whether a key has raw data, including data that will need validation. */
export function hasStorageKey(key: string): boolean {
  return readRawValue(key) !== null;
}
