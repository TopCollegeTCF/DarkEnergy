/** Математика движка без зависимостей: заменяет Phaser.Math. */

export const clamp = (value: number, min: number, max: number): number =>
  value < min ? min : value > max ? max : value;

export const clamp01 = (value: number): number => clamp(value, 0, 1);

export const lerp = (from: number, to: number, t: number): number => from + (to - from) * t;

/**
 * Коэффициент сглаживания, не зависящий от частоты кадров.
 * `perFrame` задан для 60 FPS (как lerp 0.1 у камеры Phaser); при 120 FPS
 * за два кадра получится тот же результат, что за один кадр при 60 FPS.
 */
export function frameLerp(perFrame: number, deltaMs: number): number {
  if (perFrame >= 1) return 1;
  if (perFrame <= 0) return 0;
  return 1 - Math.pow(1 - perFrame, deltaMs / (1000 / 60));
}

export type Easing = (t: number) => number;

export const Ease = {
  linear: ((t) => t) as Easing,
  sineIn: ((t) => 1 - Math.cos((t * Math.PI) / 2)) as Easing,
  sineOut: ((t) => Math.sin((t * Math.PI) / 2)) as Easing,
  sineInOut: ((t) => -(Math.cos(Math.PI * t) - 1) / 2) as Easing,
  quadOut: ((t) => 1 - (1 - t) * (1 - t)) as Easing,
  cubicOut: ((t) => 1 - Math.pow(1 - t, 3)) as Easing,
  /** Back.Out с настраиваемым перелётом (Phaser по умолчанию 1.70158). */
  backOut(t: number, overshoot = 1.70158): number {
    const u = t - 1;
    return u * u * ((overshoot + 1) * u + overshoot) + 1;
  },
} as const;

/** 0→1→0 с периодом `periodMs`: замена tween с yoyo/repeat -1. */
export function pingPong(timeMs: number, periodMs: number): number {
  const phase = (timeMs / periodMs) % 2;
  return phase <= 1 ? phase : 2 - phase;
}
