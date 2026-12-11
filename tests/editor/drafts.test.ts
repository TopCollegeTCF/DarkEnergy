import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { setStorageAdapter, STORAGE_KEYS } from '../../src/backend/storage/storage';
import { editorPreviewLevel, editorPreviewUrl, parseEditorJson, serializeEditorLevel } from '../../src/game/levels/editorPreview';
import dawn from '../../src/game/levels/data/level-01.json';
import { loadDrafts, makeDraft, newDrafts, saveDrafts } from '../../editor/src/drafts';
import { resizeLevel } from '../../editor/src/model';

const data = new Map<string, string>();
const adapter = {
  getItem: (key: string) => data.get(key) ?? null,
  setItem: (key: string, value: string) => { data.set(key, value); },
  removeItem: (key: string) => { data.delete(key); },
};

beforeEach(() => {
  data.clear();
  setStorageAdapter(adapter);
  vi.stubGlobal('localStorage', adapter);
});
afterEach(() => {
  setStorageAdapter(undefined);
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('editor drafts and safe test payload', () => {
  const sample = () => parseEditorJson(JSON.stringify(dawn));

  it('round-trips an edited map through JSON and through the private preview fragment', () => {
    const level = { ...sample(), id: 'my-first-map', name: 'Шахта + 100% #1' };
    const url = editorPreviewUrl('https://example.net/design.html?level=level-04', level);
    expect(url.search).toBe('?editor-preview=1');
    expect(url.search.includes(level.name)).toBe(false);
    expect(editorPreviewLevel(url.hash)).toEqual(level);
    expect(parseEditorJson(serializeEditorLevel(level, true))).toEqual(level);
  });

  it('rejects invalid JSON and shows a field path for invalid geometry', () => {
    expect(() => parseEditorJson('{broken')).toThrow('Некорректный JSON');
    expect(() => parseEditorJson(JSON.stringify({ ...dawn, width: 1e15 }))).toThrow('width');
    expect(() => editorPreviewLevel('')).toThrow('Черновик не передан');
  });

  it('moves an out-of-range portal when shortening a copy, but keeps edge extensions', () => {
    const level = sample();
    const floor = structuredClone(level.platforms[0]);
    resizeLevel(level, 1800, 540);
    expect(level.portal.x).toBeLessThan(1800);
    expect(level.spawn.x).toBe(140);
    expect(level.platforms[0]).toEqual(floor);
    expect(parseEditorJson(serializeEditorLevel(level))).toEqual(level);
  });

  it('persists independent drafts, a renamed title, and the active draft', () => {
    const level = sample();
    const a = makeDraft(level), b = makeDraft({ ...level, width: 5345 });
    a.title = 'Первая копия';
    const state = { ...newDrafts(), items: [a, b], active: b.key };
    expect(saveDrafts(state)).toBe(true);
    setStorageAdapter(adapter);
    expect(loadDrafts()).toEqual(state);
    expect(a.key).not.toBe(b.key);
  });

  it('recovers the earlier single-draft key without erasing it or touching game progress', () => {
    const legacy = JSON.stringify(sample());
    data.set('darkenergy-editor:draft', legacy);
    data.set(STORAGE_KEYS.progress, 'untouched');
    const result = loadDrafts();
    expect(result.items).toHaveLength(1);
    expect(result.active).toBe(result.items[0]?.key);
    expect(data.get('darkenergy-editor:draft')).toBe(legacy);
    expect(data.get(STORAGE_KEYS.progress)).toBe('untouched');
  });

  it('detects quota failure and keeps the editor operational in memory', () => {
    vi.spyOn(console,'warn').mockImplementation(() => {});
    setStorageAdapter({ ...adapter, setItem: () => { throw new Error('QuotaExceeded'); } });
    const a = makeDraft(sample());
    expect(saveDrafts({ ...newDrafts(), active: a.key, items: [a] })).toBe(false);
    expect(loadDrafts().items[0]?.key).toBe(a.key);
  });
});
