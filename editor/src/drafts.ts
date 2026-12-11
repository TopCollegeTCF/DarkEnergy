import { z } from 'zod';
import { getStorageStatus, hasStorageKey, load, save, STORAGE_KEYS, STORAGE_VERSION } from '../../src/backend/storage/storage';
import { EditorLevelSchema, parseEditorJson } from '../../src/game/levels/editorPreview';
import type { Level } from '../../src/game/levels/schema';

const DraftSchema = z.object({
  key: z.string().min(1),
  title: z.string().min(1).max(100),
  level: EditorLevelSchema,
});
const DraftsSchema = z.object({
  version: z.literal(STORAGE_VERSION),
  active: z.string().nullable(),
  items: z.array(DraftSchema).max(40),
});

export type Draft = z.infer<typeof DraftSchema>;
export type Drafts = z.infer<typeof DraftsSchema>;
export const MAX_DRAFTS = 40;
export const newDrafts = (): Drafts => ({ version: STORAGE_VERSION, active: null, items: [] });

export function makeDraft(level: Level): Draft {
  const key = globalThis.crypto?.randomUUID?.() ?? `draft-${Date.now()}-${Math.random().toString(36).slice(2)}`;
  return { key, title: level.name, level: structuredClone(level) };
}

export function readPreference(key: string): string | null {
  try { return localStorage.getItem(key); }
  catch { return null; }
}

export function loadDrafts(): Drafts {
  if (hasStorageKey(STORAGE_KEYS.editor)) return load(STORAGE_KEYS.editor, DraftsSchema, newDrafts());
  const legacy = readPreference('darkenergy-editor:draft');
  if (legacy) {
    try {
      const draft = makeDraft(parseEditorJson(legacy));
      const record = { ...newDrafts(), active: draft.key, items: [draft] };
      saveDrafts(record);
      return record;
    } catch { /* Leave an unreadable legacy record untouched. */ }
  }
  return newDrafts();
}

export function saveDrafts(record: Drafts): boolean {
  save(STORAGE_KEYS.editor, DraftsSchema.parse(record));
  return getStorageStatus() === 'persistent';
}
