import Phaser from 'phaser';
import type { GamePhase } from './PhaseMachine';

export interface DebugInfo {
  phase: GamePhase;
  fps: number;
  frameMs: number;
  physicsMs: number;
  steps: number;
  inputEvents: number;
  clones: number;
  pooled: number;
  bodies: number;
  zoom: number;
  offsetX: number;
  states: string[];
}

/** F1 — показать/скрыть статистику движка. */
export class DebugOverlay {
  private readonly text: Phaser.GameObjects.Text;
  private visible = false;

  constructor(private readonly scene: Phaser.Scene) {
    this.text = scene.add
      .text(12, 84, '', {
        fontFamily: 'Consolas, monospace',
        fontSize: '13px',
        color: '#eaf1e8',
        backgroundColor: '#0b100f',
        padding: { x: 6, y: 4 },
      })
      .setScrollFactor(0)
      .setDepth(200)
      .setVisible(false);

    scene.input.keyboard?.on('keydown-F1', this.toggle, this);
    scene.events.once(Phaser.Scenes.Events.SHUTDOWN, this.destroy, this);
  }

  private toggle(): void {
    this.visible = !this.visible;
    this.text.setVisible(this.visible);
  }

  update(info: DebugInfo): void {
    if (!this.visible) return;
    this.text.setText([
      `phase      ${info.phase}`,
      `FPS        ${info.fps.toFixed(1)}  frame ${info.frameMs.toFixed(1)} ms`,
      `physics   ${info.steps} step/frame @ 60 Hz  ${info.physicsMs.toFixed(2)} ms`,
      `input     ${info.inputEvents} событий`,
      `clones    ${info.clones} (+${info.pooled} в пуле)`,
      `bodies    ${info.bodies}`,
      `camera    zoom ${info.zoom.toFixed(2)} offset ${info.offsetX.toFixed(0)}`,
      `states    ${info.states.join(', ') || '—'}`,
      'F1 — скрыть',
    ]);
  }

  private destroy(): void {
    this.scene.input.keyboard?.off('keydown-F1', this.toggle, this);
  }
}
