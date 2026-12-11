import type { CameraMotion } from '../art/ForestAtmosphere';
import type { PowerUpType } from '../levels/schema';
import { Emitter } from './Emitter';
import type { GamePhase } from './PhaseMachine';

export interface HudSnapshot {
  title?: string;
  clones?: number;
  eggs?: number;
  eggsTotal?: number;
  deaths?: number;
  states?: string[];
}

export interface RunSummary {
  levelId: string;
  won: boolean;
  eggs: number;
  eggsTotal: number;
  survivors: number;
  deaths: number;
  elapsedMs: number;
}

export interface GameEvents {
  'run:finished': RunSummary;
  'flight:input': { kind: 'flap' | 'hold' };
  'flight:position': { levelId: string; x: number };
  'hud:update': HudSnapshot;
  'group:changed': { size: number };
  'clone:died': { x: number; y: number };
  'egg:collected': { x: number; y: number; count: number };
  'game:pause': { paused: boolean };
  'game:skip-finale': undefined;
  'settings:shake': { enabled: boolean };
  'powerup:collected': { type: PowerUpType; x: number; y: number };
  'level:complete': { levelId: string; eggs: number; deaths: number };
  'level:reloaded': { levelId: string };
  'phase:changed': { phase: GamePhase; previous: GamePhase };
  /** Кадр для фоновой атмосферы садов (отдельный canvas под Pixi). */
  'atmosphere:frame': CameraMotion;
}

/**
 * Типизированная шина событий игры. Ядро не знает о сценах и UI:
 * HUD, звук, сохранения подписываются сами. Экземпляр живёт в Engine.
 */
export class GameEventBus extends Emitter<GameEvents> {
  destroy(): void {
    this.clear();
  }
}
