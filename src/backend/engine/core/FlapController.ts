import Phaser from 'phaser';

/**
 * Управление в стиле BADLAND:
 * - нажатие (тап/пробел) — один взмах крыльев;
 * - удержание — постоянная тяга вверх;
 * - отпускание — свободное падение.
 */
export class FlapController {
  private holding = false;
  private holdStartedAt = 0;
  private enabled = true;

  onFlap: (() => void) | null = null;
  onHoldStart: (() => void) | null = null;
  onHoldEnd: (() => void) | null = null;

  constructor(private readonly scene: Phaser.Scene) {
    scene.input.on(Phaser.Input.Events.POINTER_DOWN, this.handleDown, this);
    scene.input.on(Phaser.Input.Events.POINTER_UP, this.handleUp, this);
    scene.input.on(Phaser.Input.Events.POINTER_UP_OUTSIDE, this.handleUp, this);
    scene.input.keyboard?.on('keydown-SPACE', this.handleDown, this);
    scene.input.keyboard?.on('keyup-SPACE', this.handleUp, this);
    scene.events.once(Phaser.Scenes.Events.SHUTDOWN, this.destroy, this);
  }

  /** Синтетический ввод для replay/тестов. */
  injectDown(): void {
    this.handleDown();
  }

  injectUp(): void {
    this.handleUp();
  }

  private handleDown(): void {
    if (!this.enabled || this.holding) return;
    this.holding = true;
    this.holdStartedAt = this.scene.time.now;
    this.onFlap?.();
    this.onHoldStart?.();
  }

  private handleUp(): void {
    if (!this.holding) return;
    this.holding = false;
    this.onHoldEnd?.();
  }

  get isHolding(): boolean {
    return this.holding;
  }

  get holdDurationMs(): number {
    return this.holding ? this.scene.time.now - this.holdStartedAt : 0;
  }

  setEnabled(enabled: boolean): void {
    if (!enabled) this.handleUp();
    this.enabled = enabled;
  }

  destroy(): void {
    this.scene.input.off(Phaser.Input.Events.POINTER_DOWN, this.handleDown, this);
    this.scene.input.off(Phaser.Input.Events.POINTER_UP, this.handleUp, this);
    this.scene.input.off(Phaser.Input.Events.POINTER_UP_OUTSIDE, this.handleUp, this);
    this.scene.input.keyboard?.off('keydown-SPACE', this.handleDown, this);
    this.scene.input.keyboard?.off('keyup-SPACE', this.handleUp, this);
  }
}
