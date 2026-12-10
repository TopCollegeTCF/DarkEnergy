import Phaser from 'phaser';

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
 * не используется, палитры задаются в art/palette.ts.
 */
export function createTextures(scene: Phaser.Scene): void {
  const g = scene.add.graphics();

  g.clear();
  g.fillStyle(0x121a16, 1);
  g.fillCircle(20, 20, 15);
  g.fillTriangle(6, 20, 0, 8, 12, 14);
  g.fillTriangle(34, 20, 40, 8, 28, 14);
  g.fillStyle(0xf7fff4, 1);
  g.fillCircle(15, 17, 3.5);
  g.fillCircle(26, 17, 3.5);
  g.fillStyle(0x121a16, 1);
  g.fillCircle(15.6, 17.5, 1.6);
  g.fillCircle(26.6, 17.5, 1.6);
  g.generateTexture(TEXTURES.clony, 40, 40);

  g.clear();
  g.lineStyle(6, 0x1d2a24, 1);
  g.strokeCircle(24, 24, 18);
  g.fillStyle(0x0d1411, 1);
  g.fillCircle(24, 24, 14);
  g.fillStyle(0x8fd3a8, 0.35);
  g.fillCircle(24, 24, 10);
  g.generateTexture(TEXTURES.portal, 48, 48);

  g.clear();
  g.fillStyle(0xffffff, 1);
  g.fillCircle(10, 10, 8);
  g.fillStyle(0x000000, 0.15);
  g.fillCircle(10, 10, 4);
  g.generateTexture(TEXTURES.powerup, 20, 20);

  g.clear();
  g.fillStyle(0x2a3330, 1);
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    g.fillTriangle(
      24 + Math.cos(a) * 10,
      24 + Math.sin(a) * 10,
      24 + Math.cos(a + 0.18) * 20,
      24 + Math.sin(a + 0.18) * 20,
      24 + Math.cos(a - 0.18) * 20,
      24 + Math.sin(a - 0.18) * 20,
    );
  }
  g.fillStyle(0x0f1512, 1);
  g.fillCircle(24, 24, 12);
  g.fillStyle(0x8fa098, 1);
  g.fillCircle(24, 24, 4);
  g.generateTexture(TEXTURES.saw, 48, 48);

  g.clear();
  g.fillStyle(0x111816, 1);
  g.fillCircle(14, 14, 10);
  g.lineStyle(2, 0x111816, 1);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    g.lineBetween(
      14 + Math.cos(a) * 10,
      14 + Math.sin(a) * 10,
      14 + Math.cos(a) * 14,
      14 + Math.sin(a) * 14,
    );
  }
  g.generateTexture(TEXTURES.mine, 28, 28);

  g.clear();
  g.fillStyle(0xf3f7ee, 1);
  g.fillEllipse(9, 11, 14, 18);
  g.generateTexture(TEXTURES.egg, 18, 22);

  g.destroy();
}
