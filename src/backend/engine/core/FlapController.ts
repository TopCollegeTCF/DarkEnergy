import Phaser from 'phaser';

type FlapSource = number | 'space' | 'replay';

/**
 * Управление в стиле BADLAND:
 * - нажатие (тап/пробел) — один взмах крыльев;
 * - удержание — постоянная тяга вверх;
 * - отпускание — свободное падение.
 */
export class FlapController {
  private readonly held = new Set<FlapSource>();
  private holdStartedAt = 0;
  private enabled = true;

  onFlap: (() => void) | null = null;
  onHoldStart: (() => void) | null = null;
  onHoldEnd: (() => void) | null = null;

  constructor(private readonly scene: Phaser.Scene) {
    scene.input.on(Phaser.Input.Events.POINTER_DOWN, this.pointerDown);
    scene.input.on(Phaser.Input.Events.POINTER_UP, this.pointerUp);
    scene.input.on(Phaser.Input.Events.POINTER_UP_OUTSIDE, this.pointerUp);
    scene.input.keyboard?.on('keydown-SPACE', this.spaceDown);
    scene.input.keyboard?.on('keyup-SPACE', this.spaceUp);
    scene.game.events.on(Phaser.Core.Events.BLUR, this.releaseAll);
    scene.game.events.on(Phaser.Core.Events.HIDDEN, this.releaseAll);
    scene.events.once(Phaser.Scenes.Events.SHUTDOWN, this.destroy);
  }

  /** Синтетический ввод для replay/тестов. */
  injectDown(): void {
    this.press('replay');
  }

  injectUp(): void {
    this.release('replay');
  }

  private readonly pointerDown = (pointer: Phaser.Input.Pointer): void => this.press(pointer.id);
  private readonly pointerUp = (pointer: Phaser.Input.Pointer): void => this.release(pointer.id);
  private readonly spaceDown = (event: KeyboardEvent): void => {
    if (!event.repeat) this.press('space');
  };
  private readonly spaceUp = (): void => this.release('space');

  private press(source: FlapSource): void {
    if (!this.enabled || this.held.has(source)) return;
    this.held.add(source);
    if (this.held.size !== 1) return;
    this.holdStartedAt = this.scene.time.now;
    this.onFlap?.();
    this.onHoldStart?.();
  }

  private release(source: FlapSource): void {
    if (this.held.delete(source) && !this.isHolding) this.onHoldEnd?.();
  }

  private readonly releaseAll = (): void => {
    if (!this.isHolding) return;
    this.held.clear();
    this.onHoldEnd?.();
  };

  get isHolding(): boolean {
    return this.held.size !== 0;
  }

  get holdDurationMs(): number {
    return this.isHolding ? this.scene.time.now - this.holdStartedAt : 0;
  }

  setEnabled(enabled: boolean): void {
    this.enabled = enabled;
    if (!enabled) this.releaseAll();
  }

  readonly destroy = (): void => {
    this.scene.input.off(Phaser.Input.Events.POINTER_DOWN, this.pointerDown);
    this.scene.input.off(Phaser.Input.Events.POINTER_UP, this.pointerUp);
    this.scene.input.off(Phaser.Input.Events.POINTER_UP_OUTSIDE, this.pointerUp);
    this.scene.input.keyboard?.off('keydown-SPACE', this.spaceDown);
    this.scene.input.keyboard?.off('keyup-SPACE', this.spaceUp);
    this.scene.game.events.off(Phaser.Core.Events.BLUR, this.releaseAll);
    this.scene.game.events.off(Phaser.Core.Events.HIDDEN, this.releaseAll);
    this.scene.events.off(Phaser.Scenes.Events.SHUTDOWN, this.destroy);
    this.enabled = false;
    this.held.clear();
  };
}
