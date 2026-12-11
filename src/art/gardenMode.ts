import { VIEW_HEIGHT, VIEW_WIDTH } from '../game/constants';

export const GARDEN_MODE = typeof window !== 'undefined' &&
  new URLSearchParams(window.location.search).get('mode') !== 'classic';

export function gardenViewportWidth(width: number, height: number): number {
  return Math.max(1, Math.round(width * VIEW_HEIGHT / Math.max(1, height)));
}

export const START_WIDTH = GARDEN_MODE
  ? gardenViewportWidth(window.innerWidth, window.innerHeight)
  : VIEW_WIDTH;
