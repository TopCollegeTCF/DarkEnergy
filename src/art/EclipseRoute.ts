import type Phaser from 'phaser';
import plan from './eclipse/route/layout.json';
import type { Level } from '../levels/schema';

const images = import.meta.glob<string>('./eclipse/route/*.webp', {
  eager: true, import: 'default', query: '?inline',
});

export function preloadEclipseRoute(scene: Phaser.Scene): void {
  for (const tile of plan.tiles) {
    scene.load.image(tile.key, images['./eclipse/route/' + tile.key + '.webp']);
  }
}

export function drawEclipseRoute(scene: Phaser.Scene, level: Level): void {
  for (const { key, x, y } of plan.tiles) {
    scene.add.image(x, y, key).setOrigin(0, 0).setDepth(-3).setScale(1 / plan.density);
  }

  const { x, y, width = 112, height = 146 } = level.portal;
  const portal = scene.add.graphics({ x, y }).setDepth(3);
  portal.fillStyle(0x9a6fda, .10).fillEllipse(0, 0, width + 15, height + 12);
  portal.fillStyle(0x1e102e, .46).fillEllipse(0, 0, width - 7, height - 6);
  portal.fillStyle(0xb78be8, .14).fillEllipse(0, 0, width - 13, height - 14);
  portal.lineStyle(2, 0xa977df, .46).strokeEllipse(0, 0, width + 6, height + 4);
  portal.lineStyle(2, 0xe7beff, .80).strokeEllipse(0, 0, width - 5, height - 5);
  portal.lineStyle(1, 0xf3dcff, .54).strokeEllipse(0, 0, width - 16, height - 13);
  portal.fillStyle(0xf4deff, .64).fillCircle(0, 0, 3.1);
  scene.tweens.add({ targets: portal, alpha: .58, duration: 1700,
    ease: 'Sine.InOut', yoyo: true, repeat: -1 });
}
