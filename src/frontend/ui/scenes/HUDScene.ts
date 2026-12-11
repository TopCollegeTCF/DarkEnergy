import { Text, type TextStyleOptions } from 'pixi.js';
import type { HudSnapshot } from '../../../backend/engine/core/Events';
import type { Scene, SceneContext } from '../../../backend/engine/core/scene/Scene';
import { VIEW_HEIGHT } from '../../../app/constants';

/** Классический HUD поверх пост-обработки. Обновляется только по событию hud:update. */
export class HUDScene implements Scene {
  private readonly hud: HudSnapshot = {};
  private titleText!: Text;
  private statsText!: Text;

  create(ctx: SceneContext): void {
    const style: TextStyleOptions = { fontFamily: 'Arial, sans-serif', fontSize: 18, fill: 0x0b100f };
    this.titleText = ctx.add('hud', new Text({ text: '', style }));
    this.titleText.position.set(20, 16);
    this.statsText = ctx.add('hud', new Text({ text: '', style }));
    this.statsText.position.set(20, 44);
    const help = ctx.add('hud', new Text({
      text: 'Тап/пробел — взмах  ·  Удержание — полёт  ·  Отпускание — падение  ·  F1 — движок',
      style: { fontFamily: 'Arial, sans-serif', fontSize: 14, fill: 0xeaf1e8 },
    }));
    help.position.set(20, VIEW_HEIGHT - 34);
    help.alpha = 0.85;

    ctx.onDispose(ctx.engine.events.on('hud:update', (data) => {
      Object.assign(this.hud, data);
      this.render();
    }));
    this.render();
  }

  private render(): void {
    this.titleText.text = this.hud.title ?? 'BADLAND clone';
    this.statsText.text =
      `Клоны: ${this.hud.clones ?? 0}   Яйца: ${this.hud.eggs ?? 0}/${this.hud.eggsTotal ?? 0}   Потери: ${this.hud.deaths ?? 0}`;
  }
}
