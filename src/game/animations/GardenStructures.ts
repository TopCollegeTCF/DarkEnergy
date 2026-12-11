import { Graphics } from 'pixi.js';
import type { Level } from '../levels/schema';

/** Art overlay only: dimensions come directly from the team's existing collider layout. */
export function drawGardenDecks(platforms: Level['platforms']): Graphics {
  const g = new Graphics();
  g.zIndex = -4;
  for (const deck of platforms) {
    const x = deck.x - deck.width / 2;
    const y = deck.y - deck.height / 2;
    const w = deck.width;
    const h = deck.height;
    const trim = Math.min(7, h * 0.26);
    g.rect(x, y, w, h).fill(0x171421);
    g.rect(x, y, w, trim).fill(0x272235);
    g.rect(x, y, w, 1).fill({ color: 0xa185ac, alpha: 0.48 });
    g.rect(x, y + trim, w, 2).fill(0x0d0b15);
    g.rect(x, y + h - 4, w, 4).fill(0x100e19);
    for (let i = 0; i + 19 <= w; i += 84) {
      const px = x + i;
      const right = x + Math.min(i + 80, w - 2);
      const middle = y + trim + (h - trim) * 0.5;
      g.rect(px + 2, y + trim + 3, right - px - 2, h - trim - 8).stroke({ width: 1, color: 0x453951, alpha: 0.72 });
      g.moveTo(px + 7, y + h - 5).lineTo(right - 5, y + trim + 4).stroke({ width: 2, color: 0x232032, alpha: 0.85 });
      g.circle(px + 6, y + trim + 6, 1.3).fill({ color: 0x514160, alpha: 0.85 });
      if (i % 252 === 0) g.rect(px + 12, middle, 5, 1.4).fill({ color: 0xc493a1, alpha: 0.65 });
    }
  }
  return g;
}

/** Свечение портала; пульсацию альфы задаёт GardenPresentation.update. */
export function makeGardenPortalGlow(portal: Level['portal']): Graphics {
  const g = new Graphics();
  g.position.set(portal.x, portal.y);
  g.zIndex = 3;
  g.circle(0, 0, 36).fill({ color: 0xa685e8, alpha: 0.08 });
  g.circle(0, 0, 28).fill({ color: 0xcba5ef, alpha: 0.1 });
  g.circle(0, 0, 25).stroke({ width: 2, color: 0xd8b2f6, alpha: 0.58 });
  g.circle(0, 0, 31).stroke({ width: 1, color: 0xf0d4f4, alpha: 0.4 });
  return g;
}
