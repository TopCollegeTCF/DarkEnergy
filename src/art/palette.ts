import type { LevelTheme } from '../levels/schema';

export interface Palette {
  sky: number;
  far: number;
  mid: number;
  near: number;
  ground: number;
  accent: number;
}

const PALETTES: Record<LevelTheme, Palette> = {
  dawn: {
    sky: 0xc8d3c8,
    far: 0xa8b9ad,
    mid: 0x6f8579,
    near: 0x33483e,
    ground: 0x1d2a24,
    accent: 0xf2f6ef,
  },
  noon: {
    sky: 0xdbe3d5,
    far: 0xb6c4b0,
    mid: 0x7d9176,
    near: 0x3c5038,
    ground: 0x223024,
    accent: 0xfffbe8,
  },
  dusk: {
    sky: 0x9aa89c,
    far: 0x7d8d83,
    mid: 0x54645d,
    near: 0x2b3a34,
    ground: 0x161f1b,
    accent: 0xe8d9b8,
  },
  night: {
    sky: 0x3c4a49,
    far: 0x2f3d3c,
    mid: 0x24302f,
    near: 0x151e1d,
    ground: 0x0b100f,
    accent: 0xbcd6cf,
  },
};

export function getPalette(theme: LevelTheme): Palette {
  return PALETTES[theme];
}
