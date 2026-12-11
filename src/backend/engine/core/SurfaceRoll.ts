interface Vector { x: number; y: number }
interface Body { collisionFilter: { category?: number } }
interface Contact {
  isActive: boolean;
  isSensor: boolean;
  collision: { normal: Vector; parentA: Body; parentB: Body };
}

export function supportingNormal(
  pairs: readonly Contact[],
  body: Body,
  terrainCategory: number,
): Vector | undefined {
  let best: Vector | undefined;
  let steepnessLimit = -0.5;
  for (const pair of pairs) {
    if (!pair.isActive || pair.isSensor) continue;
    const { parentA, parentB, normal } = pair.collision;
    const direction = parentA === body ? 1 : parentB === body ? -1 : 0;
    if (direction === 0) continue;
    const other = direction === 1 ? parentB : parentA;
    if (other.collisionFilter.category !== terrainCategory) continue;
    const y = normal.y * direction;
    if (y >= steepnessLimit) continue;
    steepnessLimit = y;
    best = { x: normal.x * direction, y };
  }
  return best;
}

export function rollSpeed(
  previous: number,
  velocity: Vector,
  radius: number,
  normal?: Vector,
): number {
  if (!normal || radius <= 0) return previous * 0.97;
  // Screen Y grows downwards; rightward motion on a floor rotates clockwise.
  const target = (-normal.y * velocity.x + normal.x * velocity.y) / radius;
  return previous + (target - previous) * 0.60;
}
