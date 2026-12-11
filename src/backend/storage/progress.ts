import { z } from 'zod';
import { SaveStore, type StorageBackend } from '../engine/core/storage/SaveStore';

const ProgressSchema = z.object({
  unlocked: z.array(z.string()),
  eggs: z.record(z.string(), z.number().int().nonnegative()),
});

export type Progress = z.infer<typeof ProgressSchema>;

const defaults = (): Progress => ({ unlocked: ['level-01'], eggs: {} });

export function createProgressStore(backend?: StorageBackend): SaveStore<Progress> {
  return new SaveStore<Progress>({
    key: 'darkenergy:progress',
    version: 2,
    schema: ProgressSchema,
    defaults,
    migrations: {
      // v1 — объект без конверта из ключа badland-clone-progress-v1.
      1: (data) => ({ ...defaults(), ...(data as Partial<Progress>) }),
    },
    legacy: [{ key: 'badland-clone-progress-v1', version: 1 }],
    ...(backend ? { backend } : {}),
  });
}

let store: SaveStore<Progress> | undefined;
const progressStore = (): SaveStore<Progress> => (store ??= createProgressStore());

export function loadProgress(): Progress {
  return progressStore().load();
}

export function saveProgress(progress: Progress): void {
  progressStore().save(progress);
}
