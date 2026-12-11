import type Phaser from 'phaser';
import type { Level } from '../levels/schema';

/** Art overlay only: dimensions come directly from the team's existing collider layout. */
export function drawGardenDecks(scene: Phaser.Scene, platforms: Level['platforms'], copper = false): void {
  const g = scene.add.graphics().setDepth(-4);
  for (const deck of platforms) {
    const x = deck.x - deck.width / 2;
    const y = deck.y - deck.height / 2;
    const w = deck.width;
    const h = deck.height;
    const trim = Math.min(7, h * 0.26);
    g.fillStyle(copper ? 0x211c23 : 0x171421).fillRect(x, y, w, h);
    g.fillStyle(copper ? 0x4b342e : 0x272235).fillRect(x, y, w, trim);
    g.fillStyle(copper ? 0xd99459 : 0xa185ac, 0.48).fillRect(x, y, w, 1);
    g.fillStyle(copper ? 0x1e171a : 0x0d0b15).fillRect(x, y + trim, w, 2);
    g.fillStyle(copper ? 0x17141c : 0x100e19).fillRect(x, y + h - 4, w, 4);
    if (copper && h > 90) {
      // Vertical machinery gets slotted panels and inset ribs instead of a flat wall.
      const railY = y + h * .72;
      g.fillStyle(0x151219, .93).fillRect(x + 4, railY - 5, w - 8, 24);
      g.lineStyle(1, 0x986548, .52).lineBetween(x + 4, railY - 4, x + w - 4, railY - 4);
      g.fillStyle(0x2d2226).fillRect(x + 4, railY + 13, w - 8, 4);
      for (let i = 13; i < w - 18; i += 29) {
        g.fillStyle(0x2d262c).fillRect(x + i, railY, 20, 7);
        g.fillStyle(i % 3 === 1 ? 0xe7a065 : 0x784c38, .52).fillRect(x + i + 2, railY + 2, 15, 2);
      }
      for (const rib of [x + 5, x + w - 10]) {
        g.fillStyle(0x17131c, .9).fillRect(rib, y + 9, 5, h - 20);
        g.lineStyle(1, 0x90614b, .49).lineBetween(rib, y + 10, rib, y + h - 10);
        for (let t = 18; t < h - 8; t += 41) {
          g.fillStyle(0xa78971, .53).fillCircle(rib + 2, y + t, 1.15);
        }
      }
    }
    for (let i = 0; i + 19 <= w; i += 84) {
      const px = x + i;
      const right = x + Math.min(i + 80, w - 2);
      const middle = y + trim + (h - trim) * 0.5;
      g.lineStyle(1, copper ? 0x62453c : 0x453951, 0.72).strokeRect(px + 2, y + trim + 3, right - px - 2, h - trim - 8);
      g.lineStyle(2, copper ? 0x392b2c : 0x232032, 0.85).lineBetween(px + 7, y + h - 5, right - 5, y + trim + 4);
      g.fillStyle(copper ? 0x875b49 : 0x514160, 0.85).fillCircle(px + 6, y + trim + 6, 1.3);
      if (i % 252 === 0) g.fillStyle(copper ? 0xf3b171 : 0xc493a1, 0.65).fillRect(px + 12, middle, 5, 1.4);
    }
  }
}

export function makeGardenPortalGlow(scene: Phaser.Scene, portal: Level['portal'], copper = false): Phaser.GameObjects.Graphics {
  const g = scene.add.graphics({ x: portal.x, y: portal.y }).setDepth(3);
  g.fillStyle(copper ? 0xffad6b : 0xa685e8, 0.08).fillCircle(0, 0, 36);
  g.fillStyle(copper ? 0xffcc88 : 0xcba5ef, 0.10).fillCircle(0, 0, 28);
  g.lineStyle(2, copper ? 0xffc88a : 0xd8b2f6, 0.58).strokeCircle(0, 0, 25);
  g.lineStyle(1, copper ? 0xffe6bc : 0xf0d4f4, 0.4).strokeCircle(0, 0, 31);
  scene.tweens.add({ targets: g, alpha: 0.55, duration: 930, ease: 'Sine.InOut', yoyo: true, repeat: -1 });
  return g;
}

export function drawTurbineHazardMarkers(scene: Phaser.Scene, hazards: Level['hazards']): void {
  const g = scene.add.graphics().setDepth(6);
  for (const hazard of hazards) {
    if (hazard.type === 'spike') {
      const w = hazard.width ?? 40;
      const bottom = hazard.y + (hazard.height ?? 40) / 2;
      g.lineStyle(2, 0xe99357, .70).lineBetween(hazard.x - w / 2, bottom, hazard.x + w / 2, bottom);
    } else {
      const r = Math.max(hazard.width ?? 40, hazard.height ?? 40) / 2;
      g.lineStyle(1.5, 0xff9563, .56).strokeCircle(hazard.x, hazard.y, r - 1);
      g.fillStyle(0xffbb79, .76).fillCircle(hazard.x, hazard.y, 3.2);
    }
  }
}
