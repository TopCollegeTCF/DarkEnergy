import { Graphics } from 'pixi.js';
import type { SceneContext } from '../../backend/engine/core/scene/Scene';
import type { Level } from '../levels/schema';

const IRON = 0x181321;
const EDGE = 0x594465;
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
    frame.zIndex = -6;
    const trim = scene.add('terrain', new Graphics());
    trim.zIndex = 2;
    this.beacons = scene.add('items', new Graphics());
    this.beacons.zIndex = -2;
    this.dust = scene.add('terrain', new Graphics());
    this.dust.zIndex = -7;
    this.portalRings = scene.add('items', new Graphics());
    this.portalRings.zIndex = -2;

    const floor = level.platforms.find((p) => p.width > level.width * 0.7);
    if (!floor) return;
    const ground = floor.y - floor.height / 2;

    // Shoreline: narrow signal lamps, relief ribs and occasional maintenance cabinets.
    for (let x = level.spawn.x + 185, n = 0; x < level.portal.x - 110; x += 174, n++) {
      const color = x < 1080 ? MINT : x < 1600 ? AMBER : LILAC;
      trim.rect(x - 15, ground + 8, 30, 7).fill(IRON)
        .rect(x - 9, ground + 11, 18, 1.5).fill({ color, alpha: 0.52 });
      if (n % 3 !== 0) continue;
      frame.poly([x - 37, ground, x - 30, ground - 38, x - 12, ground - 43, x + 17, ground - 43, x + 32, ground - 31, x + 32, ground])
        .fill({ color: IRON, alpha: 0.83 }).stroke({ color: EDGE, width: 1, alpha: 0.68 });
      frame.rect(x - 26, ground - 28, 48, 3).fill({ color: EDGE, alpha: 0.72 });
      for (let i = 0; i < 3; i++) frame.rect(x - 17 + 8*i, ground - 20, 3, 5).fill({ color, alpha: 0.41 - i * 0.09 });
    }

    // Deep anchor columns on the beam and gate. They are behind the actual edges.
    for (const p of level.platforms.filter((item) => item !== floor)) {
      const x = p.x - p.width / 2;
      const y = p.y - p.height / 2;
      const w = p.width;
      const bottom = y + p.height;
      const upper = y < ground * 0.4;
      const lip = upper ? bottom : y;
      const innerY = upper ? lip - 6 : lip + 6;
      for (const side of [x, x + w]) {
        frame.poly([side - 18, y + 10, side + 16, y + 10, side + 16, bottom - 7, side - 6, bottom - 7])
          .fill({ color: IRON, alpha: 0.76 }).stroke({ color: EDGE, width: 1, alpha: 0.6 });
        glow(this.beacons, side, innerY, 8, upper ? LILAC : AMBER);
      }

      if (p.height >= 90) {
        const panelY = upper ? bottom - 49 : y + 23;
        for (let px = x + 24; px + 66 <= x + w - 12; px += 95) {
          trim.roundRect(px, panelY, 62, 22, 3).fill({ color: 0x100d17, alpha: 0.8 })
            .stroke({ color: EDGE, alpha: 0.49, width: 1 });
          for (let slot = 0; slot < 5; slot++) {
            trim.moveTo(px + 11 + slot * 8, panelY + 15).lineTo(px + 16 + slot * 8, panelY + 7)
              .stroke({ width: 2, color: EDGE, alpha: 0.48 });
          }
          trim.rect(px + 51, panelY + 16, 5, 1.5).fill({ color: MINT, alpha: 0.48 });
        }
        if (upper) {
          const cableY = bottom - 66;
          trim.moveTo(x + 8, cableY - 19).lineTo(x + 26, cableY)
            .lineTo(x + w - 25, cableY).lineTo(x + w - 8, cableY - 18)
            .stroke({ width: 2, color: EDGE, alpha: 0.58 });
          for (let px = x + 28; px < x + w - 20; px += 36) {
            trim.circle(px, cableY, 2).fill({ color: LILAC, alpha: 0.41 });
          }
        }
      }

      trim.moveTo(x + 6, innerY).lineTo(x + w - 6, innerY)
        .stroke({ width: 1.5, color: upper ? LILAC : AMBER, alpha: 0.47 });
      for (let px = x + 14; px <= x + w - 20; px += 40) {
        trim.poly([px, innerY - 2, px + 9, innerY - 2, px + 15, innerY + 2, px + 6, innerY + 2])
          .fill({ color: upper ? LILAC : AMBER, alpha: 0.37 });
      }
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
    frame.poly([x - 83, ground, x - 73, y - 51, x - 49, y - 91, x + 48, y - 91, x + 75, y - 55, x + 85, ground])
      .fill({ color: IRON, alpha: 0.9 }).stroke({ color: EDGE, width: 2, alpha: 0.95 });
    frame.poly([x - 68, ground, x - 58, y - 45, x - 38, y - 72, x + 37, y - 72, x + 60, y - 47, x + 70, ground])
      .fill({ color: 0x272038, alpha: 0.92 }).stroke({ color: LILAC, width: 1, alpha: 0.5 });
    for (const dx of [-51, 51]) glow(this.beacons, x + dx, y - 26, 13, MINT);
    for (const dx of [-19, 0, 19]) glow(this.beacons, x + dx, y - 78, 10, LILAC);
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
