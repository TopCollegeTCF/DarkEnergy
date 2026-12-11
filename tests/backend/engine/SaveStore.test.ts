import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { MemoryBackend, SaveStore } from '../../../src/backend/engine/core/storage/SaveStore';
import { loadProgress } from '../../../src/backend/storage/progress';
import { setStorageAdapter } from '../../../src/backend/storage/storage';

const Schema = z.object({ coins: z.number(), name: z.string() });
type Data = z.infer<typeof Schema>;

function store(backend: MemoryBackend, version = 2) {
  return new SaveStore<Data>({
    key: 'test:save',
    version,
    schema: Schema,
    defaults: () => ({ coins: 0, name: 'new' }),
    migrations: { 1: (data) => ({ ...(data as object), name: 'migrated' }) },
    backend,
  });
}

describe('SaveStore', () => {
  it('возвращает значения по умолчанию, если сохранения нет', () => {
    expect(store(new MemoryBackend()).load()).toEqual({ coins: 0, name: 'new' });
  });

  it('сохраняет и читает данные в конверте с версией', () => {
    const backend = new MemoryBackend();
    store(backend).save({ coins: 5, name: 'a' });
    expect(JSON.parse(backend.getItem('test:save')!).v).toBe(2);
    expect(store(backend).load()).toEqual({ coins: 5, name: 'a' });
  });

  it('применяет миграции от старой версии', () => {
    const backend = new MemoryBackend();
    backend.setItem('test:save', JSON.stringify({ v: 1, savedAt: 0, data: { coins: 3 } }));
    expect(store(backend).load()).toEqual({ coins: 3, name: 'migrated' });
  });

  it('не роняет игру на повреждённых или будущих данных', () => {
    const broken = new MemoryBackend();
    broken.setItem('test:save', '{not json');
    expect(store(broken).load().name).toBe('new');

    const future = new MemoryBackend();
    future.setItem('test:save', JSON.stringify({ v: 9, savedAt: 0, data: { coins: 1, name: 'x' } }));
    expect(store(future).load().name).toBe('new');

    const invalid = new MemoryBackend();
    invalid.setItem('test:save', JSON.stringify({ v: 2, savedAt: 0, data: { coins: 'many' } }));
    expect(store(invalid).load().name).toBe('new');
  });

  it('переносит прогресс из ключа старого формата', () => {
    const backend = new MemoryBackend();
    backend.setItem('badland-clone-progress-v1', JSON.stringify({ unlocked: ['level-01', 'level-02'], eggs: { 'level-01': 2 } }));
    setStorageAdapter(backend);
    try {
      const progress = loadProgress();
      expect(progress.legacyUnlocked).toEqual(['level-01', 'level-02']);
      expect(progress.levels['level-01']).toEqual({ completed: true, eggs: [false, false, false], legacyEggCount: 2 });
      expect(backend.getItem('darkenergy:progress')).not.toBeNull();
    } finally { setStorageAdapter(undefined); }
  });
});
