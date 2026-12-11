import { describe, expect, it } from 'vitest';
import levelSource from '../../src/levels/data/level-02.json?raw';
import art from '../../src/art/eclipse/route/layout.json';
import { loadLevel } from '../../src/levels/loader';
import terrain from '../../src/levels/data/eclipse-terrain.json';
import { eclipseTerrain, pointInEclipseTerrain } from '../../src/levels/eclipseCollision';

const level = loadLevel('level-02');
const main = [
  [120,284], [500,306], [850,314], [1445,314], [1740,319],
  [2190,312], [2350,289], [2490,267], [2580,250], [2820,247],
  [3240,224], [3430,257], [3520,329], [3750,333], [4280,333],
];
const radius = 20;
function free(x: number, y: number): boolean {
  const closeToRect = (rect: {x:number;y:number;width?:number;height?:number}) =>
    Math.hypot(Math.max(0, Math.abs(x-rect.x)-(rect.width ?? 30)/2),
      Math.max(0, Math.abs(y-rect.y)-(rect.height ?? 30)/2)) <= radius;
  if (pointInEclipseTerrain(x,y) || level.hazards.some(closeToRect)) return false;
  return Array.from({length:16},(_,i)=>i*Math.PI/8).every(a=>
    !pointInEclipseTerrain(x+radius*Math.cos(a),y+radius*Math.sin(a)));

}

describe('Eclipse City level design', () => {
  it('uses the same source coordinates for the playfield and its world art', async () => {
    const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(levelSource));
    const hex = Array.from(new Uint8Array(hash), x=>x.toString(16).padStart(2,'0')).join('');
    expect(art.levelSHA256).toBe(hex);
    expect(art.width).toBe(level.width);
    expect(art.tiles.flatMap(x=>[x.x,x.x+x.width])).toEqual([0,1130,1130,2260,2260,3390,3390,4520]);
    expect(level.portal.width).toBe(112);
    expect(level.portal.height).toBe(146);
  });

  it('keeps a traversable normal-size corridor and a real floor gap', () => {
    for (let i=1;i<main.length;i++) {
      const [x0,y0]=main[i-1], [x1,y1]=main[i];
      for (let x=x0;x<=x1;x+=8) {
        expect(free(x,y0+(y1-y0)*(x-x0)/(x1-x0)), 'clearance at x='+x).toBe(true);
      }
    }
    expect(free(3030,529)).toBe(true);
  });

  it('builds collision from alpha, leaves the arch and rock corners open, and scopes it to this level', () => {
    expect(eclipseTerrain('level-01')).toBeNull();
    expect(eclipseTerrain('level-02')?.length).toBeGreaterThan(10);
    expect(level.platforms).toEqual([]);
    expect(terrain.pixelCheck.precision).toBeGreaterThan(.98);
    expect(terrain.pixelCheck.recall).toBeGreaterThan(.97);
    expect(pointInEclipseTerrain(1162,184)).toBe(true);
    expect(pointInEclipseTerrain(1162,275)).toBe(false);
    expect(pointInEclipseTerrain(2902,432)).toBe(true);
    expect(pointInEclipseTerrain(2807,414)).toBe(false);
    expect(level.hazards.every(p=>!pointInEclipseTerrain(p.x,p.y))).toBe(true);
  });

  it('places all three optional rewards in open space above and below the main route', () => {
    expect(level.eggs.every(p=>free(p.x,p.y))).toBe(true);
    expect(level.eggs.some(p=>p.y<180)).toBe(true);
    expect(level.eggs.some(p=>p.y>410)).toBe(true);
  });
});
