const PULL_RADIUS = 175;
const FULL_PULL_RADIUS = 64;
const CENTER_RADIUS = 14;
const MAX_TOWARD_SPEED = 8.5;

interface Point { x: number; y: number }
export interface PortalPull { velocity: Point; strength: number }

function strengthAtDistance(distance: number): number {
  const approach = Math.min(1, Math.max(0, (PULL_RADIUS - distance) / (PULL_RADIUS - FULL_PULL_RADIUS)));
  return approach * approach * (3 - 2 * approach);
}

export function portalCaptureStrength(position: Point, portal: Point): number {
  return strengthAtDistance(Math.hypot(portal.x - position.x, portal.y - position.y));
}

export function portalPull(position: Point, velocity: Point, portal: Point): PortalPull | null {
  const dx = portal.x - position.x;
  const dy = portal.y - position.y;
  const distanceSquared = dx * dx + dy * dy;
  if (distanceSquared >= PULL_RADIUS ** 2 || distanceSquared <= CENTER_RADIUS ** 2) return null;
  const distance = Math.sqrt(distanceSquared);
  const strength = strengthAtDistance(distance);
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
