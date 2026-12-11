export const GARDEN_ROBOT_DIAMETER = 49;
export const GARDEN_SATELLITE_DIAMETER = 21;
export const ART_EDGE_GAP = 7;

export function satelliteOrbitRadius(scale: number): number {
  return 44 * Math.max(1, scale);
}

export function minFlightCenterY(scale: number, garden: boolean): number {
  const size = Math.max(0, scale);
  const reach = garden
    ? Math.max(GARDEN_ROBOT_DIAMETER * size / 2, satelliteOrbitRadius(size) + GARDEN_SATELLITE_DIAMETER / 2)
    : 20 * size;
  return ART_EDGE_GAP + reach;
}

export function limitUpwardMotion(
  y: number, velocityY: number, scale: number, garden: boolean,
): { y: number; velocityY: number } | null {
  const top = minFlightCenterY(scale, garden);
  if (y > top || (y === top && velocityY >= 0)) return null;
  return { y: top, velocityY: Math.max(velocityY, 0) };
}
