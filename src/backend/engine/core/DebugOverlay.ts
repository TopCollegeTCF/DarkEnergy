import { Container, Graphics, Text } from 'pixi.js';
import type { GamePhase } from './PhaseMachine';
import type { SceneContext } from './scene/Scene';

export interface DebugInfo {
  phase: GamePhase;
  fps: number;
  frameMs: number;
  physicsMs: number;
  renderMs: number;
  steps: number;
  inputEvents: number;
  clones: number;
  pooled: number;
  bodies: number;
  colliders: number;
  zoom: number;
  offsetX: number;
  quality: string;
  states: string[];
}

const REFRESH_MS = 100;

/**
 * F1 — показать/скрыть статистику движка. Текст перерисовывается не чаще
 * 10 раз в секунду: каждая смена Text — растеризация и загрузка текстуры.
 */
export class DebugOverlay {
  private readonly root = new Container();
  private readonly background = new Graphics();
  private readonly text = new Text({
    text: '',
    style: { fontFamily: 'Consolas, monospace', fontSize: 13, fill: 0xeaf1e8, lineHeight: 16 },
  });
  private visible = false;
  private lastRefresh = -Infinity;

  constructor(private readonly ctx: SceneContext) {
    this.root.position.set(12, 84);
    this.text.position.set(6, 4);
    this.root.addChild(this.background, this.text);
    this.root.visible = false;
    ctx.add('debug', this.root);
    ctx.onDispose(ctx.engine.input.onPress('debug', () => this.toggle()));
  }

  private toggle(): void {
    this.visible = !this.visible;
    this.root.visible = this.visible;
    this.lastRefresh = -Infinity;
  }

  update(info: DebugInfo): void {
    if (!this.visible) return;
    const now = this.ctx.scheduler.now;
    if (now - this.lastRefresh < REFRESH_MS) return;
    this.lastRefresh = now;
    this.text.text = [
      `phase      ${info.phase}`,
      `FPS        ${info.fps.toFixed(1)}  frame ${info.frameMs.toFixed(1)} ms  render ${info.renderMs.toFixed(2)} ms`,
      `physics   ${info.steps} step/frame @ 60 Hz  ${info.physicsMs.toFixed(2)} ms (Rapier)`,
      `input     ${info.inputEvents} событий`,
      `clones    ${info.clones} (+${info.pooled} в пуле)`,
      `bodies    ${info.bodies}  colliders ${info.colliders}`,
      `camera    zoom ${info.zoom.toFixed(2)} offset ${info.offsetX.toFixed(0)}`,
      `quality   ${info.quality}`,
      `states    ${info.states.join(', ') || '—'}`,
      'F1 — скрыть',
    ].join('\n');
    this.background.clear()
      .rect(0, 0, this.text.width + 12, this.text.height + 8)
      .fill(0x0b100f);
  }
}
