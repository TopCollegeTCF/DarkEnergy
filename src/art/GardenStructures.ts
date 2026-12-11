import { Graphics } from 'pixi.js';
import type { Level } from '../levels/schema';

/** Art overlay only: dimensions come directly from the team's existing collider layout. */
export function drawGardenDecks(platforms: Level['platforms']): Graphics {
  const g = new Graphics();
  g.label = 'garden:black-terrain';
  g.zIndex = -4;
  for (const deck of platforms) {
    g.rect(deck.x - deck.width / 2, deck.y - deck.height / 2, deck.width, deck.height).fill(0x000000);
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
