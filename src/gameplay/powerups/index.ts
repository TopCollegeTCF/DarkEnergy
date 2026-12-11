import type { PowerUpType } from '../../levels/schema';

export const POWERUP_LABEL_PREFIX = 'powerup:';

/** Цвета маркеров пауэр-апов; логика эффектов — в state/CloneState.ts и CloneGroup. */
export const POWERUP_COLORS: Record<PowerUpType, number> = {
  'size-up': 0x8fd3a8,
  'size-down': 0xa8d6c0,
  'speed-up': 0xf3c96b,
  'speed-down': 0xd9c79a,
  duplicate: 0x9fd0ff,
  'super-clone': 0xb8a6ff,
  'time-fast': 0xffa06a,
  'time-slow': 0x9fc4ff,
  sticky: 0xcf9fff,
  bouncy: 0x7fe0b0,
  'roll-cw': 0xf0a0c0,
  'roll-ccw': 0xd0a0f0,
  cube: 0x91e2e8,
};
