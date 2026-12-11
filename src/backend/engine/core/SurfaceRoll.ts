interface Vector { x: number; y: number }

/** Visual angular speed, in radians per fixed step; never modifies the body. */
export function rollSpeed(previous: number, velocity: Vector, radius: number, normal?: Vector): number {
  if (!normal || radius <= 0) return previous * 0.97;
  const target = (-normal.y * velocity.x + normal.x * velocity.y) / radius;
  return previous + (target - previous) * 0.60;
}
