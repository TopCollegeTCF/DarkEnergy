const CLONE_SPRITE_RADIUS = 20;
const TOP_PADDING = 7;
const EXIT_MARGIN_X = 28;
const EXIT_MARGIN_Y = 120;

interface Position { x: number; y: number }
interface Size { width: number; height: number }

export function limitTopEdge(y: number, velocityY: number, scale: number) {
  const top = TOP_PADDING + CLONE_SPRITE_RADIUS * scale;
  if (y > top || (y === top && velocityY >= 0)) return null;
  return { y: top, velocityY: Math.max(velocityY, 0) };
}

export function hasLeftLevel(position: Position, level: Size): boolean {
  return position.x > level.width + EXIT_MARGIN_X ||
    position.y > level.height + EXIT_MARGIN_Y;
}
