import type { Level } from '../../levels/schema';

/** Opt-in test route; campaign layouts and saved progress stay independent. */
export function animationDemo(base: Level): Level {
  const width = 4980;
  return {
    ...base,
    name: 'Eclipse City — демонстрация анимаций',
    width,
    spawn: { x: 120, y: 240 },
    portal: { x: 4840, y: 425 },
    platforms: [
      { type: 'platform', x: width / 2, y: 519, width, height: 42 },
      { type: 'platform', x: 850, y: 403, width: 170, height: 20 },
      { type: 'platform', x: 2410, y: 438, width: 155, height: 20 },
    ],
    powerups: [
      { type: 'duplicate', x: 335, y: 450 },
      { type: 'time-slow', x: 520, y: 450 },
      { type: 'time-fast', x: 730, y: 345 },
      { type: 'cube', x: 1000, y: 451 },
      { type: 'cube', x: 1260, y: 451 },
      { type: 'sticky', x: 2030, y: 452 },
      { type: 'bouncy', x: 2290, y: 452 },
      { type: 'roll-cw', x: 2890, y: 442 },
    ],
    hazards: [
      { type: 'saw', x: 1340, y: 333 },
      { type: 'mine', x: 1560, y: 445 },
      { type: 'turret', x: 1910, y: 345 },
      { type: 'laser', x: 2230, y: 215 },
      { type: 'rock', x: 2630, y: 235 },
      { type: 'freeze', x: 3060, y: 310 },
      { type: 'spike', x: 3430, y: 479, width: 75, height: 29, warningMs: 760 },
      { type: 'spike-launcher', x: 3780, y: 359 },
      { type: 'flame', x: 4310, y: 387 },
    ],
    eggs: [
      { id: 'preview-1', label: 'Искры', x: 435, y: 475 },
      { id: 'preview-2', label: 'Мерцание', x: 2450, y: 394 },
    ],
    decorations: [],
  };
}
