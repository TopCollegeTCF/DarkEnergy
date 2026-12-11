import Phaser from 'phaser';
import { getBus, type HudSnapshot } from '../../../backend/engine/core/Events';
import { VIEW_HEIGHT } from '../../../app/constants';

export class HUDScene extends Phaser.Scene {
  private readonly hud: HudSnapshot = {};
  private titleText!: Phaser.GameObjects.Text;
  private statsText!: Phaser.GameObjects.Text;

  constructor() {
    super('HUD');
  }

  create(): void {
    const style: Phaser.Types.GameObjects.Text.TextStyle = {
      fontFamily: 'Arial, sans-serif',
      fontSize: '18px',
      color: '#0b100f',
    };

    this.titleText = this.add.text(20, 16, '', style).setDepth(100);
    this.statsText = this.add.text(20, 44, '', style).setDepth(100);
    this.add
      .text(20, VIEW_HEIGHT - 34, 'Тап/пробел — взмах  ·  Удержание — полёт  ·  Отпускание — падение  ·  F1 — движок', {
        fontFamily: 'Arial, sans-serif',
        fontSize: '14px',
        color: '#eaf1e8',
      })
      .setAlpha(0.85)
      .setDepth(100);

    const bus = getBus(this);
    bus.on('hud:update', this.updateHud, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, this.detach, this);
    this.render();
  }

  private updateHud(data: HudSnapshot): void {
    Object.assign(this.hud, data);
    this.render();
  }

  private render(): void {
    this.titleText.setText(this.hud.title ?? 'BADLAND clone');
    this.statsText.setText(
      `Клоны: ${this.hud.clones ?? 0}   Яйца: ${this.hud.eggs ?? 0}/${this.hud.eggsTotal ?? 0}   Потери: ${this.hud.deaths ?? 0}`,
    );
  }

  private detach(): void {
    getBus(this).off('hud:update', this.updateHud, this);
  }
}
