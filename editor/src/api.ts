import { LevelSchema, type Level } from '../../src/game/levels/schema';
import { LEVEL_IDS, loadLevel } from '../../src/game/levels/loader';

/** Клиент REST-плагина tools/vite/levels.ts (работает только в dev-сервере редактора). */

export interface ProjectLevel {
  id: string;
  level: Level | null;
  error?: string;
}

export async function listProjectLevels(): Promise<ProjectLevel[]> {
  if (!import.meta.env.DEV) return LEVEL_IDS.map(id => ({ id, level: loadLevel(id) }));
  const response = await fetch('/__levels');
  if (!response.ok) throw new Error(`GET /__levels: ${response.status}`);
  const items = (await response.json()) as { id: string; data: unknown }[];
  return items.map(({ id, data }) => {
    const parsed = LevelSchema.safeParse(data);
    return parsed.success ? { id, level: parsed.data } : { id, level: null, error: parsed.error.message };
  });
}

export async function saveProjectLevel(level: Level): Promise<void> {
  if (!import.meta.env.DEV) throw new Error('В браузерной версии используйте экспорт JSON.');
  const response = await fetch(`/__levels/${encodeURIComponent(level.id)}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(level),
  });
  if (!response.ok) {
    const payload = (await response.json().catch(() => ({}))) as { error?: string };
    throw new Error(payload.error ?? `PUT: ${response.status}`);
  }
}
