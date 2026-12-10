const STORAGE_KEY = 'badland-clone-progress-v1';

export interface Progress {
  unlocked: string[];
  eggs: Record<string, number>;
}

const DEFAULT_PROGRESS: Progress = {
  unlocked: ['level-01'],
  eggs: {},
};

export function loadProgress(): Progress {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { ...DEFAULT_PROGRESS };
    return { ...DEFAULT_PROGRESS, ...(JSON.parse(raw) as Partial<Progress>) };
  } catch {
    return { ...DEFAULT_PROGRESS };
  }
}

export function saveProgress(progress: Progress): void {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(progress));
}
