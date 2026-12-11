import { readFile, writeFile } from 'node:fs/promises';

/** Import the three new Tigrib maps into the active Rapier/editor format. Leave our first level alone. */
for (const id of ['level-02', 'level-03', 'level-04']) {
  const raw = JSON.parse(await readFile(new URL(`../tests/game/levels/data/${id}.json`, import.meta.url), 'utf8'));
  if (raw.id !== id || raw.portal.length !== 1) throw Error(`Invalid route: ${id}`);
  const platform = ({ points }) => {
    const xs = points.map(p => p.x), ys = points.map(p => p.y);
    const left = Math.min(...xs), right = Math.max(...xs), top = Math.min(...ys), bottom = Math.max(...ys);
    const corners = new Set(points.map(p => `${p.x},${p.y}`));
    if (points.length !== 4 || !(right > left && bottom > top) ||
      ![left,right].every(x => [top,bottom].every(y => corners.has(`${x},${y}`)))) {
      throw Error(`Cannot import a non-rectangular platform: ${id}`);
    }
    return { type: 'platform', x: (left + right) / 2, y: (top + bottom) / 2, width: right - left, height: bottom - top };
  };
  const supported = new Set(['hazard','powerup','time-sphere','egg']);
  if (raw.objects.some(o => !supported.has(o.type))) throw Error(`Unknown object in ${id}`);
  const output = {
    id, name: raw.name, theme: raw.palette,
    width: raw.length, height: raw.height, scrollSpeed: raw.scrollSpeed, spawn: raw.spawn, portal: raw.portal[0],
    platforms: raw.terrain.map(platform),
    hazards: raw.objects.filter(o => o.type === 'hazard').map(({hazard: type,x,y,width,height}) => ({type,x,y,width,height})),
    powerups: raw.objects.filter(o => ['powerup','time-sphere'].includes(o.type)).map(({powerup,effect,x,y,radius}) => ({type: effect ?? powerup,x,y,radius})),
    eggs: raw.objects.filter(o => o.type === 'egg').map(({id,label,x,y}) => ({id,label,x,y})),
    decorations: raw.foreground,
  };
  await writeFile(new URL(`../src/game/levels/data/${id}.json`, import.meta.url), JSON.stringify(output, null, 2) + '\n');
}
