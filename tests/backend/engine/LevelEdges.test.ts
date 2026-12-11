import { describe, expect, it } from 'vitest';
import { hasLeftLevel, limitTopEdge } from '../../../src/backend/engine/core/LevelEdges';

describe('flight near the edges', () => {
  it('keeps the classic sprite inside the camera even when enlarged', () => {
    expect(limitTopEdge(11, -7, 1)).toEqual({ y: 27, velocityY: 0 });
    expect(limitTopEdge(36, -4, 1.5)).toEqual({ y: 37, velocityY: 0 });
  });

  it('allows the clone to fall immediately after releasing the input', () => {
    expect(limitTopEdge(27, 1, 1)).toBeNull();
    expect(limitTopEdge(20, 2, 1)).toEqual({ y: 27, velocityY: 2 });
  });

  it('resets only after the clone has passed the edge or fallen below the level', () => {
    const level = { width: 3200, height: 540 };
    expect(hasLeftLevel({ x: 3228, y: 27 }, level)).toBe(false);
    expect(hasLeftLevel({ x: 3229, y: 27 }, level)).toBe(true);
    expect(hasLeftLevel({ x: 600, y: 660 }, level)).toBe(false);
    expect(hasLeftLevel({ x: 600, y: 661 }, level)).toBe(true);
  });
});
