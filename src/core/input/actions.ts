import type { InputBindings } from './Input';

/** Действия игры и их привязки. Геймплей знает только имена действий. */
export type GameAction = 'flap' | 'restart' | 'debug' | 'fullscreen';

export const GAME_BINDINGS: InputBindings<GameAction> = {
  flap: { keys: ['Space'], pointer: true },
  restart: { keys: ['KeyR'] },
  debug: { keys: ['F1'] },
  fullscreen: { keys: ['KeyF'] },
};
