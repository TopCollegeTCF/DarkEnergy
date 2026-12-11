import type { CameraMotion } from '../../../game/animations/ForestAtmosphere';
import type { PowerUpType } from '../../../game/levels/schema';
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
  collectedEggIds: readonly string[];
  survivors: number;
  deaths: number;
  elapsedMs: number;
}

type PowerUpPickup = { type: PowerUpType; x: number; y: number };
type LevelCompletion = { levelId: string; eggs: number; deaths: number };

export interface GameEvents {
  'game:pause': Record<string, never>;
  'game:resume': Record<string, never>;
  'run:finished': RunSummary;
  'flight:input': { kind: 'flap' | 'hold' };
  'flight:position': { levelId: string; x: number };
  'hud:update': HudSnapshot;
  'group:changed': { size: number };
  'clones:changed': { size: number };
  'clone:died': { x: number; y: number };
  'swarm:died': { levelId: string; deaths: number };
  'powerup:collected': PowerUpPickup;
  'powerup:picked': PowerUpPickup;
  'egg:collected': { levelId: string; count: number; total: number };
  'portal:entered': { levelId: string; x: number; y: number };
  'level:started': { levelId: string };
  'level:complete': LevelCompletion;
  'level:completed': LevelCompletion;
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
