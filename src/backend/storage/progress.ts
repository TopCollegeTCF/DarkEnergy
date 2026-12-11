import { z } from 'zod';
import {
  hasStorageKey,
  load,
  loadLegacy,
  save,
  STORAGE_KEYS,
  STORAGE_VERSION,
} from './storage';

const LEGACY_STORAGE_KEY = 'badland-clone-progress-v1';

const ProgressSchema = z.object({
  unlocked: z.array(z.string()),
  eggs: z.record(z.string(), z.number()),
});

const VersionedProgressSchema = ProgressSchema.extend({ version: z.literal(STORAGE_VERSION) });

export interface Progress {
  unlocked: string[];
  eggs: Record<string, number>;
}

const DEFAULT_PROGRESS: Progress = {
  unlocked: ['level-01'],
  eggs: {},
};

const DEFAULT_VERSIONED_PROGRESS = {
  ...DEFAULT_PROGRESS,
  version: STORAGE_VERSION,
};

export function loadProgress(): Progress {
  if (hasStorageKey(STORAGE_KEYS.progress)) {
    const stored = load(STORAGE_KEYS.progress, VersionedProgressSchema, DEFAULT_VERSIONED_PROGRESS);
    return { unlocked: stored.unlocked, eggs: stored.eggs };
  }
  return loadLegacy(LEGACY_STORAGE_KEY, ProgressSchema, DEFAULT_PROGRESS);
}

export function saveProgress(progress: Progress): void {
  save(STORAGE_KEYS.progress, { ...progress, version: STORAGE_VERSION });
}
