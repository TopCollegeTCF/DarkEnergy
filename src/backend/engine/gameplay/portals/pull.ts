const APPROACH_DISTANCE = 175;
const FULL_PULL_DISTANCE = 95;
const CENTER_RADIUS = 14;
const MAX_TOWARD_SPEED = 8.5;

interface Point { x: number; y: number }
export interface PortalPull { velocity: Point; strength: number }

export function portalCaptureStrength(position: Point, portal: Point): number {
  // The clear exit corridor spans the full height; a fast arrival cannot fly over the portal.
  const approach = Math.min(1, Math.max(0,
    (position.x - portal.x + APPROACH_DISTANCE) / (APPROACH_DISTANCE - FULL_PULL_DISTANCE),
  ));
  return approach * approach * (3 - 2 * approach);
}

export function portalPull(position: Point, velocity: Point, portal: Point): PortalPull | null {
  const strength = portalCaptureStrength(position, portal);
  if (strength === 0) return null;
  const dx = portal.x - position.x;
  const dy = portal.y - position.y;
  const distanceSquared = dx * dx + dy * dy;
  if (distanceSquared <= CENTER_RADIUS ** 2) {
    return { velocity: { x: 0, y: 0 }, strength };
  }
  const distance = Math.sqrt(distanceSquared);
  const targetSpeed = Math.min(MAX_TOWARD_SPEED, distance * 0.19);
  const blend = strength * 0.26;
  return {
    velocity: {
      x: velocity.x + (dx / distance * targetSpeed - velocity.x) * blend,
      y: velocity.y + (dy / distance * targetSpeed - velocity.y) * blend,
    },
    strength,
  };
}

export function reachedPortal(position: Point, portal: Point): boolean {
  const dx = portal.x - position.x;
  const dy = portal.y - position.y;
  return dx * dx + dy * dy <= CENTER_RADIUS ** 2;
}
