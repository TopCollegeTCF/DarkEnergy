interface Position { x: number; y: number }
interface Size { width: number; height: number }

export function hasLeftLevel(position: Position, level: Size): boolean {
  return position.x > level.width + 28 || position.y > level.height + 120;
}
