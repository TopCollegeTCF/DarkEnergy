import Phaser from 'phaser';

/**
 * Управление в стиле BADLAND:
 * - нажатие (тап/пробел) — один взмах крыльев;
 * - удержание — постоянная тяга вверх;
 * - отпускание — свободное падение.
 */
export class FlapController {
  private holding = false;
  onFlap: (() => void) | null = null;

  constructor(private readonly scene: Phaser.Scene) {
    scene.input.on(Phaser.Input.Events.POINTER_DOWN, this.handleDown, this);
    scene.input.on(Phaser.Input.Events.POINTER_UP, this.handleUp, this);
    scene.input.on(Phaser.Input.Events.POINTER_UP_OUTSIDE, this.handleUp, this);
    scene.input.keyboard?.on('keydown-SPACE', this.handleDown, this);
    scene.input.keyboard?.on('keyup-SPACE', this.handleUp, this);
    scene.events.once(Phaser.Scenes.Events.SHUTDOWN, this.destroy, this);
  }

  private handleDown(): void {
    if (this.holding) return;
    this.holding = true;
    this.onFlap?.();
  }

  private handleUp(): void {
    this.holding = false;
  }

  get isHolding(): boolean {
    return this.holding;
  }

  destroy(): void {
    this.scene.input.off(Phaser.Input.Events.POINTER_DOWN, this.handleDown, this);
    this.scene.input.off(Phaser.Input.Events.POINTER_UP, this.handleUp, this);
    this.scene.input.off(Phaser.Input.Events.POINTER_UP_OUTSIDE, this.handleUp, this);
    this.scene.input.keyboard?.off('keydown-SPACE', this.handleDown, this);
    this.scene.input.keyboard?.off('keyup-SPACE', this.handleUp, this);
  }
}
