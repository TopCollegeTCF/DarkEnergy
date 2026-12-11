import { Graphics } from 'pixi.js';
import type { SceneContext } from '../core/scene/Scene';
import type { Level } from '../levels/schema';

const INK = 0x000000;
const LILAC = 0xd4a9ff;
const MINT = 0x97e7ed;
const AMBER = 0xffae79;

function glow(g: Graphics, x: number, y: number, r: number, color: number) {
  g.circle(x, y, r).fill({ color, alpha: 0.035 })
    .circle(x, y, r * 0.65).fill({ color, alpha: 0.09 })
    .circle(x, y, Math.max(1.4, r * 0.16)).fill({ color, alpha: 0.92 });
}

/** Hand-placed scenery for First Flight. These objects never enter the physics world. */
export class FirstFlightScenery {
  private readonly beacons: Graphics;
  private readonly dust: Graphics;
  private readonly portalRings: Graphics;
  private readonly dustOriginX: number;
  private readonly reducedMotion: boolean;
  private time = 0;

  constructor(scene: SceneContext, level: Level) {
    this.reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.dustOriginX = level.spawn.x;
    const frame = scene.add('terrain', new Graphics());
    frame.label = 'garden:black-structures';
    frame.zIndex = -6;
    this.beacons = scene.add('items', new Graphics());
    this.beacons.zIndex = -2;
    this.dust = scene.add('terrain', new Graphics());
    this.dust.zIndex = -7;
    this.portalRings = scene.add('items', new Graphics());
    this.portalRings.zIndex = -2;

    const floor = level.platforms.find((p) => p.width > level.width * 0.7);
    if (!floor) return;
    const ground = floor.y - floor.height / 2;

    // Cabinets read through their outline only. No colored face, seam or status lamp.
    for (let x = level.spawn.x + 185, n = 0; x < level.portal.x - 110; x += 522, n++) {
      if (n % 2 === 0) {
        frame.poly([x - 37, ground, x - 33, ground - 28, x - 22, ground - 38,
          x + 17, ground - 38, x + 33, ground - 28, x + 33, ground]).fill(INK);
        frame.rect(x - 16, ground - 44, 13, 9).fill(INK);
      } else {
        frame.poly([x - 32, ground, x - 32, ground - 30, x - 23, ground - 36,
          x + 24, ground - 36, x + 31, ground - 23, x + 31, ground]).fill(INK);
        frame.rect(x + 13, ground - 42, 9, 10).fill(INK);
      }
    }

    // Structural supports follow the existing beam and gate; they are decoration.
    for (const deck of level.platforms.filter(item => item !== floor)) {
      const left = deck.x - deck.width / 2;
      const top = deck.y - deck.height / 2;
      const bottom = top + deck.height;
      frame.poly([left + 12, top + 8, left + 12, bottom - 7,
        left - 6, bottom - 11, left - 6, top + 21]).fill(INK);
      const right = left + deck.width;
      frame.poly([right - 12, top + 8, right + 6, top + 21,
        right + 6, bottom - 11, right - 12, bottom - 7]).fill(INK);
    }

    // Warm markers belong to hazards; purple light belongs to the way out.
    for (const h of level.hazards) {
      if (h.type === 'spike') continue; // the toothed silhouette stays unobscured
      const r = Math.max(h.width ?? 40, h.height ?? 40) / 2;
      this.beacons.circle(h.x, h.y, r + 8).stroke({ color: AMBER, width: 1.2, alpha: 0.67 });
      glow(this.beacons, h.x - r - 6, h.y + 2, 8, AMBER);
      glow(this.beacons, h.x + r + 6, h.y + 2, 8, AMBER);
    }

    const { x, y } = level.portal;
    // Keep an open arch so the colored exit effect stays distinct from the scenery.
    frame.poly([x - 83, ground, x - 73, y - 51, x - 49, y - 91, x + 48, y - 91,
      x + 75, y - 55, x + 85, ground, x + 56, ground, x + 53, y - 36,
      x + 32, y - 57, x - 32, y - 57, x - 53, y - 36, x - 56, ground]).fill(INK);
    this.portalRings.position.set(x, y);
    this.portalRings.circle(0, 0, 54).fill({ color: LILAC, alpha: 0.045 })
      .circle(0, 0, 43).stroke({ width: 1.5, color: LILAC, alpha: 0.7 })
      .circle(0, 0, 38).stroke({ width: 1, color: MINT, alpha: 0.28 });
    for (let i = 0; i < 12; i++) {
      const angle = i * Math.PI / 6;
      const px = Math.cos(angle), py = Math.sin(angle);
      this.portalRings.moveTo(px * 44, py * 44).lineTo(px * 49, py * 49)
        .stroke({ color: LILAC, width: i % 3 === 0 ? 2 : 1, alpha: 0.75 });
    }

    // Sparse atmospheric particles. Positions are deterministic, geometry is cached.
    for (let i = 0; i < 78; i++) {
      const px = (i * 197 + (i % 5) * 31) % level.width;
      const py = 86 + (i * 127 + (i % 7) * 55) % 375;
      this.dust.circle(px - this.dustOriginX, py, i % 9 === 0 ? 1.7 : 0.9)
        .fill({ color: i % 6 === 0 ? MINT : LILAC, alpha: i % 9 === 0 ? 0.49 : 0.25 });
    }
    this.dust.x = this.dustOriginX;
  }

  update(deltaMs: number): void {
    if (this.reducedMotion) return;
    this.time += Math.min(deltaMs, 50) / 1000;
    this.beacons.alpha = 0.82 + Math.sin(this.time * 2.4) * 0.15;
    this.dust.position.set(this.dustOriginX + Math.sin(this.time * 0.43) * 18, Math.sin(this.time * 0.55) * 6);
    this.dust.alpha = 0.65 + Math.sin(this.time * 0.8) * 0.2;
    this.portalRings.rotation = this.time * 0.16;
    this.portalRings.alpha = 0.77 + Math.sin(this.time * 2.1) * 0.2;
  }
}
