import { VIEW_HEIGHT } from '../../app/constants';

export const GARDEN_MODE = typeof window !== 'undefined' &&
  new URLSearchParams(window.location.search).get('mode') !== 'classic';

/** Ширина логического вида при фиксированной высоте (режим fill-height рендера). */
export function gardenViewportWidth(width: number, height: number): number {
  return Math.max(1, Math.round(width * VIEW_HEIGHT / Math.max(1, height)));
}
