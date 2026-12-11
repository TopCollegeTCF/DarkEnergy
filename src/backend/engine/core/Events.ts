import Phaser from 'phaser';
import type { PowerUpType } from '../../../game/levels/schema';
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
  'hud:update': HudSnapshot;
  'group:changed': { size: number };
  'clone:died': { x: number; y: number };
  'powerup:collected': { type: PowerUpType; x: number; y: number };
  'level:complete': { levelId: string; eggs: number; deaths: number };
  'phase:changed': { phase: GamePhase; previous: GamePhase };
}

type Handler<K extends keyof GameEvents> = (payload: GameEvents[K]) => void;

/** Типизированная шина событий: ядро не знает о конкретных сценах и UI. */
export class GameEventBus {
  private readonly emitter = new Phaser.Events.EventEmitter();

  emit<K extends keyof GameEvents>(type: K, payload: GameEvents[K]): void {
    this.emitter.emit(type, payload);
  }

  on<K extends keyof GameEvents>(type: K, handler: Handler<K>, context?: unknown): this {
    this.emitter.on(type, handler, context);
    return this;
  }

  off<K extends keyof GameEvents>(type: K, handler: Handler<K>, context?: unknown): this {
    this.emitter.off(type, handler, context);
    return this;
  }

  destroy(): void {
    this.emitter.removeAllListeners();
  }
}

export function getBus(scene: Phaser.Scene): GameEventBus {
  const bus = scene.registry.get('events') as GameEventBus | undefined;
  if (!bus) throw new Error('GameEventBus не зарегистрирован в BootScene');
  return bus;
}
