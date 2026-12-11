import { z } from 'zod';
import { hasStorageKey, load, loadLegacy, save, STORAGE_KEYS, STORAGE_VERSION } from './storage';

const LEGACY_STORAGE_KEY = 'badland-clone-progress-v1';
const ProgressSchema = z.object({
  unlocked: z.array(z.string()),
  eggs: z.record(z.string(), z.number().int().nonnegative()),
  completed: z.array(z.string()).optional(),
  bestTimes: z.record(z.string(), z.number().nonnegative()).optional(),
});
const Envelope = z.object({ v: z.union([z.literal(1), z.literal(2)]), data: ProgressSchema });
const VersionedProgress = ProgressSchema.extend({ version: z.literal(STORAGE_VERSION) });

export type Progress = z.infer<typeof ProgressSchema>;
const defaults: Progress = { unlocked: ['level-01'], eggs: {} };

export function loadProgress(): Progress {
  if (hasStorageKey(STORAGE_KEYS.progress)) {
    const { version: _version, ...progress } = load(
      STORAGE_KEYS.progress,
      VersionedProgress,
      { ...defaults, version: STORAGE_VERSION },
      (value) => {
        // Efka used an earlier {v, data} envelope at this very same key.
        const old = Envelope.safeParse(value);
        return old.success ? { ...old.data.data, version: STORAGE_VERSION } : undefined;
      },
    );
    return progress;
  }
  const progress = loadLegacy(LEGACY_STORAGE_KEY, ProgressSchema, defaults);
  if (hasStorageKey(LEGACY_STORAGE_KEY)) saveProgress(progress);
  return progress;
}

export function saveProgress(progress: Progress): void {
  const record = VersionedProgress.safeParse({ ...progress, version: STORAGE_VERSION });
  if (record.success) save(STORAGE_KEYS.progress, record.data);
}
