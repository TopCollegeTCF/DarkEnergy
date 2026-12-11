import { Graphics } from 'pixi.js';
import type { Engine } from '../../backend/engine/core/Engine';

export const TEXTURES = {
  clony: 'tex-clony',
  portal: 'tex-portal',
  powerup: 'tex-powerup',
  saw: 'tex-saw',
  mine: 'tex-mine',
  egg: 'tex-egg',
} as const;

/**
 * Силуэтные текстуры генерируются кодом: оригинальная графика BADLAND
 * не используется, палитры задаются в art/palette.ts. Каждая фигура
 * растеризуется один раз в текстуру (2× для чёткости), спрайты её делят.
 */
export function createTextures(engine: Engine): void {
  const make = (key: string, width: number, height: number, draw: (g: Graphics) => void): void => {
    const g = new Graphics();
    draw(g);
    const resolution = Math.max(2, engine.renderer.app.renderer.resolution);
    engine.textures.get(key)?.destroy(true);
    engine.textures.set(key, engine.renderer.generateTexture(g, width, height, resolution));
    g.destroy();
  };

  make(TEXTURES.clony, 40, 40, (g) => {
    g.circle(20, 20, 15).fill(0x121a16);
    g.poly([6, 20, 0, 8, 12, 14]).fill(0x121a16);
    g.poly([34, 20, 40, 8, 28, 14]).fill(0x121a16);
    g.circle(15, 17, 3.5).fill(0xf7fff4);
    g.circle(26, 17, 3.5).fill(0xf7fff4);
    g.circle(15.6, 17.5, 1.6).fill(0x121a16);
    g.circle(26.6, 17.5, 1.6).fill(0x121a16);
  });

  make(TEXTURES.portal, 48, 48, (g) => {
    g.circle(24, 24, 18).stroke({ width: 6, color: 0x1d2a24 });
    g.circle(24, 24, 14).fill(0x0d1411);
    g.circle(24, 24, 10).fill({ color: 0x8fd3a8, alpha: 0.35 });
  });

  make(TEXTURES.powerup, 20, 20, (g) => {
    g.circle(10, 10, 8).fill(0xffffff);
    g.circle(10, 10, 4).fill({ color: 0x000000, alpha: 0.15 });
  });

  make(TEXTURES.saw, 48, 48, (g) => {
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      g.poly([
        24 + Math.cos(a) * 10, 24 + Math.sin(a) * 10,
        24 + Math.cos(a + 0.18) * 20, 24 + Math.sin(a + 0.18) * 20,
        24 + Math.cos(a - 0.18) * 20, 24 + Math.sin(a - 0.18) * 20,
      ]).fill(0x2a3330);
    }
    g.circle(24, 24, 12).fill(0x0f1512);
    g.circle(24, 24, 4).fill(0x8fa098);
  });

  make(TEXTURES.mine, 28, 28, (g) => {
    g.circle(14, 14, 10).fill(0x111816);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      g.moveTo(14 + Math.cos(a) * 10, 14 + Math.sin(a) * 10).lineTo(14 + Math.cos(a) * 14, 14 + Math.sin(a) * 14);
    }
    g.stroke({ width: 2, color: 0x111816 });
  });

  make(TEXTURES.egg, 18, 22, (g) => {
    g.ellipse(9, 11, 7, 9).fill(0xf3f7ee);
  });
}
