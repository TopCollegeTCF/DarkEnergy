import { GARDEN_MODE } from '../game/animations/gardenMode';
import { GAME_BINDINGS } from '../backend/engine/core/input/actions';
import type { EngineOptions } from '../backend/engine/core/Engine';
import { browserQualityEnvironment, detectQuality } from '../backend/engine/core/render/Quality';
import { VIEW_HEIGHT, VIEW_WIDTH } from './constants';

/**
 * Физика в пикселях. Значения пересчитаны из прежней настройки Matter.js
 * (сила за шаг 16.67 мс, масса шара r=14 при плотности 0.001), чтобы
 * ощущение полёта не изменилось при переходе на Rapier:
 *   gravity  y=1 × 0.001          → 1000 px/с²
 *   flap     -0.012 (одним шагом) → Δv = -325 px/с
 *   hold     -0.003 на шаг        → 4870 px/с²
 *   drift    0.0004 на шаг        → 650 px/с², пока vx < 300 px/с
 *   frictionAir 0.02              → linearDamping 1.22 1/с
 *   max |vy| 11 px/шаг            → 660 px/с
 */
export const PHYSICS = {
  pixelsPerMeter: 50,
  gravity: 1000,
  cloneRadius: 14,
  flapDeltaV: -325,
  holdAccel: -4870,
  driftAccel: 650,
  maxDriftSpeed: 300,
  maxSpeedY: 660,
  linearDamping: 1.2245,
} as const;

export function engineOptions(host: HTMLElement): EngineOptions {
  return {
    host,
    view: { width: VIEW_WIDTH, height: VIEW_HEIGHT, fit: GARDEN_MODE ? 'fill-height' : 'letterbox' },
    transparent: GARDEN_MODE,
    background: GARDEN_MODE ? 0x0c0920 : 0x0b0d0c,
    quality: detectQuality(browserQualityEnvironment()),
    bindings: GAME_BINDINGS,
    adaptiveQuality: true,
  };
}
