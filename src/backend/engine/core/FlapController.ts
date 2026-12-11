import type { Input } from './input/Input';
import type { GameAction } from './input/actions';

/**
 * Управление в стиле BADLAND:
 * - нажатие (тап/пробел) — один взмах крыльев;
 * - удержание — постоянная тяга вверх;
 * - отпускание — свободное падение.
 *
 * Читает ввод раз в фиксированный шаг (step()), поэтому взмах и тяга
 * синхронизированы с физикой и одинаково воспроизводятся в replay.
 */
export class FlapController {
  private holding = false;
  private holdSteps = 0;
  private enabled = true;

  onFlap: (() => void) | null = null;
  onHoldStart: (() => void) | null = null;
  onHoldEnd: (() => void) | null = null;

  constructor(private readonly input: Input<GameAction>) {}

  /** Синтетический ввод для replay/тестов. */
  injectDown(): void {
    this.input.inject('flap', true, 'replay');
  }

  injectUp(): void {
    this.input.inject('flap', false, 'replay');
  }

  /** Вызывать в начале каждого фиксированного шага сцены. */
  step(): void {
    if (!this.enabled) return;
    if (this.input.pressed('flap') && !this.holding) {
      this.holding = true;
      this.holdSteps = 0;
      this.onFlap?.();
      this.onHoldStart?.();
    }
    if (this.holding && !this.input.held('flap')) {
      this.holding = false;
      this.onHoldEnd?.();
    }
    if (this.holding) this.holdSteps += 1;
  }

  get isHolding(): boolean {
    return this.holding;
  }

  get holdDurationMs(): number {
    return this.holding ? (this.holdSteps * 1000) / 60 : 0;
  }

  setEnabled(enabled: boolean): void {
    if (!enabled) {
      this.input.releaseAction('flap');
      if (this.holding) {
        this.holding = false;
        this.holdSteps = 0;
        this.onHoldEnd?.();
      }
    }
    this.enabled = enabled;
  }

  destroy(): void {
    this.onFlap = this.onHoldStart = this.onHoldEnd = null;
    this.setEnabled(false);
  }
}
