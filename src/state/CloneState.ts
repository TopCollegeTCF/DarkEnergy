import type { PowerUpType } from '../levels/schema';

/**
 * Единое состояние эффектов стаи. Хранится в CloneGroup, а не в каждом клоне:
 * так комбинации пауэр-апов не расходятся между клонами.
 */
export interface CloneState {
  size: number;
  speed: number;
  sticky: boolean;
  bouncy: boolean;
  timeScale: number;
  roll: -1 | 0 | 1;
  isCube: boolean;
}

export function createCloneState(): CloneState {
  return {
    size: 1,
    speed: 1,
    sticky: false,
    bouncy: false,
    timeScale: 1,
    roll: 0,
    isCube: false,
  };
}

export function applyPowerUp(state: CloneState, type: PowerUpType): void {
  switch (type) {
    case 'size-up':
      state.size = Math.min(1.8, state.size * 1.3);
      break;
    case 'size-down':
      state.size = Math.max(0.5, state.size / 1.3);
      break;
    case 'speed-up':
      state.speed = Math.min(2, state.speed * 1.25);
      break;
    case 'speed-down':
      state.speed = Math.max(0.5, state.speed / 1.25);
      break;
    case 'time-fast':
      state.timeScale = 1.4;
      break;
    case 'time-slow':
      state.timeScale = 0.5;
      break;
    case 'sticky':
      state.sticky = true;
      state.bouncy = false;
      break;
    case 'bouncy':
      state.bouncy = true;
      state.sticky = false;
      break;
    case 'roll-cw':
      state.roll = 1;
      break;
    case 'roll-ccw':
      state.roll = -1;
      break;
    case 'cube':
      state.isCube = !state.isCube;
      break;
    case 'duplicate':
    case 'super-clone':
      // Размножение обрабатывается в CloneGroup (нужен доступ к сцене).
      break;
  }
}
