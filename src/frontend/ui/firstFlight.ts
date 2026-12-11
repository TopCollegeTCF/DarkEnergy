export type FirstFlightCue = 'climb' | 'drop' | 'gate';

const CUE_WINDOWS: ReadonlyArray<readonly [number, number, FirstFlightCue]> = [
  [760, 1450, 'climb'],
  [1590, 2140, 'drop'],
  [2660, 3300, 'gate'],
];

export function firstFlightCue(x: number): FirstFlightCue | undefined {
  return CUE_WINDOWS.find(([start, end]) => x >= start && x < end)?.[2];
}

export function approachingFirstBonus(x: number, bonusX: number | undefined): boolean {
  return bonusX !== undefined && x >= bonusX - 220 && x <= bonusX + 45;
}
