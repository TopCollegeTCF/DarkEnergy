interface Vector { x: number; y: number }

/** Visual angular speed, in radians per fixed step; never modifies the body. */
export function rollSpeed(
  previous: number, velocity: Vector, radius: number, normal?: Vector, direction: -1 | 0 | 1 = 0,
): number {
  if (direction !== 0) {
    // One turn per 40 physics steps, eased from the current visual spin.
    const target = direction * Math.PI / 20;
    return previous + (target - previous) * 0.60;
  }
  if (!normal || radius <= 0) return previous * 0.97;
  const target = (-normal.y * velocity.x + normal.x * velocity.y) / radius;
  return previous + (target - previous) * 0.60;
}
