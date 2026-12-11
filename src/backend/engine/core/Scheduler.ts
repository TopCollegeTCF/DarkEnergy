import { clamp01, Ease, type Easing } from './math';

interface Timer {
  at: number;
  callback: () => void;
  cancelled: boolean;
}

export interface TweenConfig {
  duration: number;
  delay?: number;
  ease?: Easing;
  /** t — прогресс после easing (0..1). */
  onUpdate: (t: number) => void;
  onComplete?: () => void;
}

interface Tween extends TweenConfig {
  start: number;
  cancelled: boolean;
}

export interface Cancelable {
  cancel(): void;
}

/**
 * Отложенные вызовы и tween'ы в игровом времени сцены (замена
 * scene.time.delayedCall и scene.tweens). Время идёт только в update(),
 * поэтому пауза сцены автоматически замораживает таймеры.
 */
export class Scheduler {
  private time = 0;
  private timers: Timer[] = [];
  private tweens: Tween[] = [];

  get now(): number {
    return this.time;
  }

  after(delayMs: number, callback: () => void): Cancelable {
    const timer: Timer = { at: this.time + Math.max(0, delayMs), callback, cancelled: false };
    this.timers.push(timer);
    return { cancel: () => { timer.cancelled = true; } };
  }

  tween(config: TweenConfig): Cancelable {
    const tween: Tween = { ...config, start: this.time + (config.delay ?? 0), cancelled: false };
    this.tweens.push(tween);
    return { cancel: () => { tween.cancelled = true; } };
  }

  /** Последовательность tween'ов: следующий стартует после завершения предыдущего. */
  chain(steps: TweenConfig[], onComplete?: () => void): Cancelable {
    let current: Cancelable | null = null;
    let cancelled = false;
    const run = (index: number): void => {
      if (cancelled) return;
      const step = steps[index];
      if (!step) {
        onComplete?.();
        return;
      }
      current = this.tween({
        ...step,
        onComplete: () => {
          step.onComplete?.();
          run(index + 1);
        },
      });
    };
    run(0);
    return {
      cancel: () => {
        cancelled = true;
        current?.cancel();
      },
    };
  }

  update(deltaMs: number): void {
    this.time += Math.max(0, deltaMs);

    if (this.timers.length) {
      const due = this.timers.filter((timer) => !timer.cancelled && timer.at <= this.time);
      this.timers = this.timers.filter((timer) => !timer.cancelled && timer.at > this.time);
      due.sort((a, b) => a.at - b.at).forEach((timer) => timer.callback());
    }

    if (this.tweens.length) {
      const active = this.tweens;
      this.tweens = [];
      const keep: Tween[] = [];
      for (const tween of active) {
        if (tween.cancelled) continue;
        if (this.time < tween.start) {
          keep.push(tween);
          continue;
        }
        const raw = tween.duration > 0 ? clamp01((this.time - tween.start) / tween.duration) : 1;
        tween.onUpdate((tween.ease ?? Ease.linear)(raw));
        if (raw >= 1) tween.onComplete?.();
        else keep.push(tween);
      }
      // Tween'ы, созданные в колбэках, уже лежат в this.tweens.
      this.tweens = keep.concat(this.tweens);
    }
  }

  clear(): void {
    this.timers = [];
    this.tweens = [];
  }
}
