import type Phaser from 'phaser';
import type { Level } from '../levels/schema';

/** Art overlay only: dimensions come directly from the team's existing collider layout. */
export function drawGardenDecks(scene: Phaser.Scene, platforms: Level['platforms']): void {
  const g = scene.add.graphics().setDepth(-4);
  for (const deck of platforms) {
    const x = deck.x - deck.width / 2;
    const y = deck.y - deck.height / 2;
    const w = deck.width;
    const h = deck.height;
    const trim = Math.min(7, h * 0.26);
    g.fillStyle(0x171421).fillRect(x, y, w, h);
    g.fillStyle(0x272235).fillRect(x, y, w, trim);
    g.fillStyle(0xa185ac, 0.48).fillRect(x, y, w, 1);
    g.fillStyle(0x0d0b15).fillRect(x, y + trim, w, 2);
    g.fillStyle(0x100e19).fillRect(x, y + h - 4, w, 4);
    for (let i = 0; i + 19 <= w; i += 84) {
      const px = x + i;
      const right = x + Math.min(i + 80, w - 2);
      const middle = y + trim + (h - trim) * 0.5;
      g.lineStyle(1, 0x453951, 0.72).strokeRect(px + 2, y + trim + 3, right - px - 2, h - trim - 8);
      g.lineStyle(2, 0x232032, 0.85).lineBetween(px + 7, y + h - 5, right - 5, y + trim + 4);
      g.fillStyle(0x514160, 0.85).fillCircle(px + 6, y + trim + 6, 1.3);
      if (i % 252 === 0) g.fillStyle(0xc493a1, 0.65).fillRect(px + 12, middle, 5, 1.4);
    }
  }
}

export function makeGardenPortalGlow(scene: Phaser.Scene, portal: Level['portal']): Phaser.GameObjects.Graphics {
  const g = scene.add.graphics({ x: portal.x, y: portal.y }).setDepth(3);
  g.fillStyle(0xa685e8, 0.08).fillCircle(0, 0, 36);
  g.fillStyle(0xcba5ef, 0.10).fillCircle(0, 0, 28);
  g.lineStyle(2, 0xd8b2f6, 0.58).strokeCircle(0, 0, 25);
  g.lineStyle(1, 0xf0d4f4, 0.4).strokeCircle(0, 0, 31);
  scene.tweens.add({ targets: g, alpha: 0.55, duration: 930, ease: 'Sine.InOut', yoyo: true, repeat: -1 });
  return g;
}
