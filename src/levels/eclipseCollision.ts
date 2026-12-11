import terrain from './data/eclipse-terrain.json';

export function eclipseTerrain(levelId: string): ReadonlyArray<{
  readonly x: number;
  readonly quads: ReadonlyArray<readonly number[]>;
}> | null {
  return levelId === terrain.levelId ? terrain.chunks : null;
}

export function terrainVertices(q: readonly number[]): {x: number; y: number}[] {
  const [x0, x1, topLeft, bottomLeft, topRight, bottomRight] = q;
  return [
    { x: x0, y: topLeft }, { x: x1, y: topRight },
    { x: x1, y: bottomRight }, { x: x0, y: bottomLeft },
  ];
}

export function pointInEclipseTerrain(x: number, y: number): boolean {
  return terrain.chunks.some(chunk => chunk.quads.some(q => {
    const [x0, x1, a, b, c, d] = q;
    if (x < x0 || x >= x1) return false;
    const t = (x - x0) / (x1 - x0);
    return y >= a + (c - a) * t && y <= b + (d - b) * t;
  }));
}
