export const FIXED_STEP_MS = 1000 / 60;
export const MAX_STEPS_PER_FRAME = 5;
const MAX_FRAME_DELTA_MS = 100;

/**
 * Детерминированный фиксированный шаг для Matter.js.
 * Ограничивает число шагов на кадр, чтобы после долгой паузы не было
 * «спирали смерти» из сотен шагов подряд.
 */
export class PhysicsClock {
  private accumulator = 0;
  private stepsLastFrame = 0;

  step(deltaMs: number, onStep: () => void): void {
    this.accumulator += Math.min(Math.max(deltaMs, 0), MAX_FRAME_DELTA_MS);
    this.stepsLastFrame = 0;

    while (this.accumulator >= FIXED_STEP_MS && this.stepsLastFrame < MAX_STEPS_PER_FRAME) {
      onStep();
      this.accumulator -= FIXED_STEP_MS;
      this.stepsLastFrame += 1;
    }

    if (this.accumulator > FIXED_STEP_MS * MAX_STEPS_PER_FRAME) {
      this.accumulator = 0;
    }
  }

  get steps(): number {
    return this.stepsLastFrame;
  }

  get interpolation(): number {
    return Math.min(1, this.accumulator / FIXED_STEP_MS);
  }

  reset(): void {
    this.accumulator = 0;
    this.stepsLastFrame = 0;
  }
}
