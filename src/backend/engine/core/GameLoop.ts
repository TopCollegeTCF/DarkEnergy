import { PhysicsClock, FIXED_STEP_MS } from './PhysicsClock';

export interface LoopHooks {
  /** Перед каждым фиксированным шагом (применить очередь ввода). */
  beginStep(step: number): void;
  /** Фиксированный шаг 60 Гц: физика и логика. */
  fixedUpdate(stepMs: number, step: number): void;
  /** После шага (сбросить pressed/released). */
  endStep(step: number): void;
  /** Раз в кадр: интерполяция, анимация, камера. alpha ∈ [0, 1). */
  update(deltaMs: number, alpha: number): void;
  /** Нарисовать кадр. */
  render(timeSeconds: number): void;
  /** После рендера (оверлеи на отдельных canvas). */
  postRender?(): void;
  /** Замер кадра. */
  sample?(physicsMs: number, renderMs: number, frameMs: number, steps: number): void;
}

/**
 * Игровой цикл: requestAnimationFrame → N фиксированных шагов 60 Гц
 * (накопитель PhysicsClock) → update с alpha интерполяции → render.
 * Логика и физика не зависят от частоты экрана (60/90/120/144 Гц).
 */
export class GameLoop {
  readonly clock = new PhysicsClock();
  private frame = 0;
  private last: number | null = null;
  private elapsed = 0;
  private running = false;
  private scale = 1;
  private paused = false;
  private resumeAtNextFrame = false;
  private readonly postRender = new Set<() => void>();

  constructor(
    private readonly hooks: LoopHooks,
    private readonly raf: (cb: FrameRequestCallback) => number = (cb) => requestAnimationFrame(cb),
    private readonly caf: (id: number) => void = (id) => cancelAnimationFrame(id),
  ) {}

  /** Время цикла в мс с момента start() (только пока цикл идёт). */
  get now(): number {
    return this.elapsed;
  }

  get isRunning(): boolean {
    return this.running;
  }

  get timeScale(): number {
    return this.scale;
  }

  get isPaused(): boolean {
    return this.paused;
  }

  setPaused(paused: boolean): void {
    if (paused === this.paused) return;
    this.paused = paused;
    this.last = null;
    if (!paused) this.resumeAtNextFrame = true;
  }

  setTimeScale(scale: number): void {
    if (!Number.isFinite(scale) || scale < 0.25 || scale > 2) throw new RangeError('World time scale must be 0.25–2');
    this.scale = scale;
  }

  start(): void {
    if (this.running) return;
    this.running = true;
    this.last = null;
    this.frame = this.raf(this.tick);
  }

  stop(): void {
    this.running = false;
    this.caf(this.frame);
  }

  /** Подписка на конец кадра. Возвращает функцию отписки. */
  onPostRender(callback: () => void): () => void {
    this.postRender.add(callback);
    return () => this.postRender.delete(callback);
  }

  /** Один кадр вручную (тесты, пошаговая отладка). */
  advance(deltaMs: number): void {
    if (this.paused) return;
    const hooks = this.hooks;
    const worldDelta = Math.max(0, Math.min(deltaMs, 100)) * this.scale;
    this.elapsed += worldDelta;
    const physicsStart = performance.now();
    this.clock.step(worldDelta, (step) => {
      hooks.beginStep(step);
      hooks.fixedUpdate(FIXED_STEP_MS, step);
      hooks.endStep(step);
    });
    const physicsMs = performance.now() - physicsStart;

    hooks.update(worldDelta, this.clock.interpolation);
    const renderStart = performance.now();
    hooks.render(this.elapsed / 1000);
    hooks.postRender?.();
    this.postRender.forEach((callback) => callback());
    hooks.sample?.(physicsMs, performance.now() - renderStart, deltaMs, this.clock.steps);
  }

  private readonly tick = (now: number): void => {
    if (!this.running) return;
    if (!this.paused) {
      const delta = this.last === null ? (this.resumeAtNextFrame ? 0 : FIXED_STEP_MS) : now - this.last;
      this.last = now;
      this.resumeAtNextFrame = false;
      this.advance(delta);
    }
    if (this.running) this.frame = this.raf(this.tick);
  };
}
