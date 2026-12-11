export interface StorageBackend {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export class MemoryBackend implements StorageBackend {
  private readonly items = new Map<string, string>();

  getItem(key: string): string | null {
    return this.items.get(key) ?? null;
  }

  setItem(key: string, value: string): void {
    this.items.set(key, value);
  }

  removeItem(key: string): void {
    this.items.delete(key);
  }
}

/**
 * localStorage, если он доступен и пишется (Safari private mode, iframe с
 * запретом storage бросают исключения), иначе память на время сессии.
 */
export function browserStorage(): StorageBackend {
  try {
    const storage = globalThis.localStorage;
    const probe = '__darkenergy_probe__';
    storage.setItem(probe, '1');
    storage.removeItem(probe);
    return storage;
  } catch {
    return new MemoryBackend();
  }
}

/** Совместимо с zod: LevelSchema, ProgressSchema и т.п. */
export interface SafeParser<T> {
  safeParse(input: unknown): { success: true; data: T } | { success: false };
}

export interface SaveStoreOptions<T> {
  key: string;
  /** Текущая версия формата. Растёт при любом несовместимом изменении. */
  version: number;
  schema: SafeParser<T>;
  defaults: () => T;
  /** migrations[n] переводит данные версии n в версию n + 1. */
  migrations?: Record<number, (data: unknown) => unknown>;
  /** Старые ключи без конверта { v, data } (данные до появления SaveStore). */
  legacy?: { key: string; version: number }[];
  backend?: StorageBackend;
}

interface Envelope {
  v: number;
  savedAt: number;
  data: unknown;
}

function isEnvelope(value: unknown): value is Envelope {
  return typeof value === 'object' && value !== null
    && typeof (value as Envelope).v === 'number' && 'data' in value;
}

/**
 * Версионированное сохранение: конверт { v, savedAt, data }, цепочка миграций
 * и валидация схемой. Повреждённые или несовместимые данные не роняют игру —
 * возвращаются значения по умолчанию.
 */
export class SaveStore<T> {
  private readonly backend: StorageBackend;

  constructor(private readonly options: SaveStoreOptions<T>) {
    this.backend = options.backend ?? browserStorage();
  }

  load(): T {
    const current = this.read(this.options.key);
    if (current !== undefined) return current;

    for (const legacy of this.options.legacy ?? []) {
      const raw = this.readRaw(legacy.key);
      if (raw === undefined) continue;
      const data = this.upgrade(raw, legacy.version);
      if (data !== undefined) {
        this.save(data);
        return data;
      }
    }
    return this.options.defaults();
  }

  save(data: T): boolean {
    const envelope: Envelope = { v: this.options.version, savedAt: Date.now(), data };
    try {
      this.backend.setItem(this.options.key, JSON.stringify(envelope));
      return true;
    } catch {
      return false;
    }
  }

  update(mutate: (draft: T) => void): T {
    const data = this.load();
    mutate(data);
    this.save(data);
    return data;
  }

  clear(): void {
    try {
      this.backend.removeItem(this.options.key);
    } catch {
      // Хранилище недоступно — очищать нечего.
    }
  }

  private read(key: string): T | undefined {
    const raw = this.readRaw(key);
    if (raw === undefined) return undefined;
    if (!isEnvelope(raw)) return undefined;
    return this.upgrade(raw.data, raw.v);
  }

  private readRaw(key: string): unknown {
    try {
      const text = this.backend.getItem(key);
      return text === null ? undefined : (JSON.parse(text) as unknown);
    } catch {
      return undefined;
    }
  }

  private upgrade(data: unknown, fromVersion: number): T | undefined {
    if (fromVersion > this.options.version) return undefined;
    let value = data;
    try {
      for (let v = fromVersion; v < this.options.version; v++) {
        const migrate = this.options.migrations?.[v];
        if (!migrate) return undefined;
        value = migrate(value);
      }
    } catch {
      return undefined;
    }
    const parsed = this.options.schema.safeParse(value);
    return parsed.success ? parsed.data : undefined;
  }
}
