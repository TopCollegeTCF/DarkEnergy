export type QualityLevel = 'low' | 'medium' | 'high';

export interface QualityProfile {
  level: QualityLevel;
  /** Верхняя граница devicePixelRatio для canvas. */
  maxResolution: number;
  antialias: boolean;
  /** Пост-обработка всего кадра (виньетка, зерно, грейдинг). */
  postFx: boolean;
  /** Туман на слоях параллакса и число октав шума в нём. */
  fog: boolean;
  fogOctaves: number;
  /** Силуэтный шейдер с контровым светом на рельефе. */
  silhouette: boolean;
}

export const QUALITY_PROFILES: Record<QualityLevel, QualityProfile> = {
  low: { level: 'low', maxResolution: 1, antialias: false, postFx: false, fog: true, fogOctaves: 2, silhouette: false },
  medium: { level: 'medium', maxResolution: 1.5, antialias: false, postFx: true, fog: true, fogOctaves: 3, silhouette: true },
  high: { level: 'high', maxResolution: 2, antialias: true, postFx: true, fog: true, fogOctaves: 4, silhouette: true },
};

export interface QualityEnvironment {
  search: string;
  coarsePointer: boolean;
  cores: number;
}

/** ?quality=low|medium|high перекрывает автоопределение. */
export function detectQuality(env: QualityEnvironment): QualityProfile {
  const requested = new URLSearchParams(env.search).get('quality');
  if (requested === 'low' || requested === 'medium' || requested === 'high') {
    return QUALITY_PROFILES[requested];
  }
  if (env.coarsePointer) return QUALITY_PROFILES[env.cores >= 6 ? 'medium' : 'low'];
  return QUALITY_PROFILES.high;
}

export function browserQualityEnvironment(): QualityEnvironment {
  return {
    search: globalThis.location?.search ?? '',
    coarsePointer: typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches,
    cores: globalThis.navigator?.hardwareConcurrency ?? 4,
  };
}

export function lowerQuality(level: QualityLevel): QualityLevel | null {
  if (level === 'high') return 'medium';
  if (level === 'medium') return 'low';
  return null;
}

/**
 * Понижает качество, если кадр стабильно дольше бюджета (мобильные GPU).
 * Повышать обратно не пытается: дёргание качества заметнее, чем его потеря.
 */
export class AdaptiveQuality {
  private slowMs = 0;

  constructor(
    private readonly budgetMs = 22,
    private readonly patienceMs = 3000,
  ) {}

  /** Возвращает true, когда пора снизить качество. */
  sample(frameMs: number): boolean {
    if (frameMs > this.budgetMs) this.slowMs += frameMs;
    else this.slowMs = Math.max(0, this.slowMs - frameMs * 0.5);
    if (this.slowMs < this.patienceMs) return false;
    this.slowMs = 0;
    return true;
  }
}
