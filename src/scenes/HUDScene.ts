import Phaser from 'phaser';
import { VIEW_HEIGHT } from '../game/constants';

interface HudData {
  title?: string;
  clones?: number;
  eggs?: number;
  deaths?: number;
}

export class HUDScene extends Phaser.Scene {
  private readonly hud: HudData = {};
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
      .text(20, VIEW_HEIGHT - 34, 'Тап/пробел — взмах  ·  Удержание — полёт  ·  Отпускание — падение', {
        fontFamily: 'Arial, sans-serif',
        fontSize: '14px',
        color: '#eaf1e8',
      })
      .setAlpha(0.85)
      .setDepth(100);

    this.game.events.on('hud:update', this.updateHud, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, this.detach, this);
    this.render();
  }

  private updateHud(data: HudData): void {
    Object.assign(this.hud, data);
    this.render();
  }

  private render(): void {
    this.titleText.setText(this.hud.title ?? 'BADLAND clone');
    this.statsText.setText(
      `Клоны: ${this.hud.clones ?? 0}   Яйца: ${this.hud.eggs ?? 0}/3   Потери: ${this.hud.deaths ?? 0}`,
    );
  }

  private detach(): void {
    this.game.events.off('hud:update', this.updateHud, this);
  }
}
