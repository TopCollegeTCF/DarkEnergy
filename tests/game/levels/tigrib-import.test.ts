import { describe, expect, it } from 'vitest';
import { LEVEL_IDS, loadLevel } from '../../../src/game/levels/loader';
import { LevelSchema as TigribSchema } from './schema';
import donated01 from './data/level-01.json';
import donated02 from './data/level-02.json';
import donated03 from './data/level-03.json';
import donated04 from './data/level-04.json';
import availableSprites from '../../../src/game/animations/tigrib-foreground/sources.json';

describe('Tigrib campaign import', () => {
  it('keeps First Flight and registers the three new routes after it', () => {
    expect(LEVEL_IDS).toEqual(['level-01', 'level-02', 'level-03', 'level-04']);
    expect(loadLevel('level-01').width).toBe(4650);
    expect(TigribSchema.parse(donated01).length).toBe(3200);
  });

  it.each([donated02, donated03, donated04])('keeps the authored route objects for $id', (input) => {
    const source = TigribSchema.parse(input);
    const level = loadLevel(source.id);
    expect(level.theme).toBe(source.palette);
    expect(level.width).toBe(source.length);
    expect(level.scrollSpeed).toBe(source.scrollSpeed);
    expect(level.portal).toEqual(source.portal[0]);
    expect(level.platforms).toHaveLength(source.terrain.length);
    expect(level.hazards).toHaveLength(source.objects.filter(p => p.type === 'hazard').length);
    expect(level.powerups).toHaveLength(source.objects.filter(p => p.type === 'powerup' || p.type === 'time-sphere').length);
    expect(level.eggs.map(({id,x,y}) => ({id,x,y}))).toEqual(source.objects.filter(p => p.type === 'egg').map(({id,x,y})=>({id,x,y})));
    expect(level.decorations).toEqual(source.foreground);
    expect(level.decorations?.every(d => Object.hasOwn(availableSprites, d.asset))).toBe(true);
  });

  it('keeps both Night time spheres and their sensor size', () => {
    expect(loadLevel('level-04').powerups).toEqual([
      { type: 'time-slow', x: 1200, y: 260, radius: 20 },
      { type: 'time-fast', x: 2300, y: 260, radius: 20 },
    ]);
  });
});
