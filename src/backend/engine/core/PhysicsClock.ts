export const FIXED_STEP_MS = 1000 / 60;
export const FIXED_STEP_S = 1 / 60;
export const MAX_STEPS_PER_FRAME = 5;
const MAX_FRAME_DELTA_MS = 100;
const STEP_EPSILON_MS = 1e-8;

/**
 * Детерминированный фиксированный шаг 60 Гц (Rapier + игровая логика).
 * Ограничивает число шагов на кадр, чтобы после долгой паузы не было
 * «спирали смерти» из сотен шагов подряд. Остаток аккумулятора даёт
 * коэффициент интерполяции рендера `interpolation` ∈ [0, 1).
 */
export class PhysicsClock {
  private accumulator = 0;
  private stepsLastFrame = 0;
  private totalSteps = 0;

  step(deltaMs: number, onStep: (stepIndex: number) => void): void {
    this.accumulator += Math.min(Math.max(deltaMs, 0), MAX_FRAME_DELTA_MS);
    this.stepsLastFrame = 0;

    while (this.accumulator + STEP_EPSILON_MS >= FIXED_STEP_MS && this.stepsLastFrame < MAX_STEPS_PER_FRAME) {
      onStep(this.totalSteps);
      this.accumulator = Math.max(0, this.accumulator - FIXED_STEP_MS);
      this.stepsLastFrame += 1;
      this.totalSteps += 1;
    }

    if (this.accumulator > FIXED_STEP_MS * MAX_STEPS_PER_FRAME) {
      this.accumulator = 0;
    }
  }

  /** Сколько шагов сделано в последнем кадре. */
  get steps(): number {
    return this.stepsLastFrame;
  }

  /** Номер следующего шага с момента reset(): время для replay и логики. */
  get stepIndex(): number {
    return this.totalSteps;
  }

  get interpolation(): number {
    return Math.min(1, this.accumulator / FIXED_STEP_MS);
  }

  reset(): void {
    this.accumulator = 0;
    this.stepsLastFrame = 0;
    this.totalSteps = 0;
  }
}
