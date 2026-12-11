import { LevelSchema, type Level } from './schema';

/**
 * Реестр уровней: все src/game/levels/data/*.json подключаются автоматически,
 * новый файл из редактора появляется без правки кода.
 */
const modules = import.meta.glob<unknown>('./data/*.json', { eager: true, import: 'default' });

const RAW_LEVELS: Record<string, unknown> = {};
for (const [path, data] of Object.entries(modules)) {
  const id = path.slice(path.lastIndexOf('/') + 1, -'.json'.length);
  RAW_LEVELS[id] = data;
}

export const LEVEL_IDS = Object.keys(RAW_LEVELS).sort();

export function loadLevel(id: string): Level {
  const raw = RAW_LEVELS[id];
  if (!raw) {
    throw new Error(`Unknown level: ${id}`);
  }
  return LevelSchema.parse(raw);
}

/** ?level=<id> (кнопка «Тестовый прогон» в редакторе) или первый уровень. */
export function requestedLevelId(search = globalThis.location?.search ?? ''): string {
  const requested = new URLSearchParams(search).get('level');
  if (requested && requested in RAW_LEVELS) return requested;
  return LEVEL_IDS[0] ?? 'level-01';
}

type ReloadListener = (id: string) => void;
const listeners = new Set<ReloadListener>();

/** Подписка на горячую замену уровня (dev-сервер Vite). */
export function onLevelHotReload(listener: ReloadListener): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** Применить новую версию уровня; невалидный JSON отклоняется, игра не падает. */
export function replaceLevel(id: string, raw: unknown): boolean {
  const parsed = LevelSchema.safeParse(raw);
  if (!parsed.success) {
    console.warn(`[levels] ${id}: изменения не применены —`, parsed.error.issues);
    return false;
  }
  RAW_LEVELS[id] = raw;
  if (!LEVEL_IDS.includes(id)) LEVEL_IDS.push(id);
  // Копия: слушатель перезапускает сцену, и новая сцена подписывается заново.
  [...listeners].forEach((listener) => listener(id));
  return true;
}

export interface LevelHotPayload {
  id: string;
  data: unknown;
}

if (import.meta.hot) {
  // Событие шлёт плагин tools/vite/levels.ts при сохранении JSON.
  import.meta.hot.on('darkenergy:level', (payload: LevelHotPayload) => {
    if (replaceLevel(payload.id, payload.data)) console.info(`[levels] ${payload.id} перезагружен`);
  });
  import.meta.hot.on('darkenergy:level-error', (payload: { id: string; message: string }) => {
    console.warn(`[levels] ${payload.id}: ${payload.message}`);
  });
}
