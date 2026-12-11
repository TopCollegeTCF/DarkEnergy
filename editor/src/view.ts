import { POWERUP_COLORS } from '../../src/backend/engine/gameplay/powerups';
import type { Level } from '../../src/game/levels/schema';
import { allRefs, boxOf, isResizable, type Ref } from './model';

export interface ViewCamera {
  x: number;
  y: number;
  zoom: number;
}

const hex = (color: number): string => `#${color.toString(16).padStart(6, '0')}`;

/** Canvas 2D-отрисовка уровня для редактора (быстро и без WebGL-контекста). */
export class LevelView {
  readonly camera: ViewCamera = { x: -40, y: -40, zoom: 0.5 };
  private readonly ctx: CanvasRenderingContext2D;
  private width = 1;
  private height = 1;
  private dpr = 1;

  constructor(readonly canvas: HTMLCanvasElement) {
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas 2D is not available');
    this.ctx = ctx;
  }

  resize(): void {
    this.dpr = Math.min(2, window.devicePixelRatio || 1);
    this.width = Math.max(1, this.canvas.clientWidth);
    this.height = Math.max(1, this.canvas.clientHeight);
    this.canvas.width = Math.round(this.width * this.dpr);
    this.canvas.height = Math.round(this.height * this.dpr);
  }

  toWorld(clientX: number, clientY: number): { x: number; y: number } {
    const rect = this.canvas.getBoundingClientRect();
    return {
      x: (clientX - rect.left) / this.camera.zoom + this.camera.x,
      y: (clientY - rect.top) / this.camera.zoom + this.camera.y,
    };
  }

  zoomAt(clientX: number, clientY: number, factor: number): void {
    const before = this.toWorld(clientX, clientY);
    this.camera.zoom = Math.min(4, Math.max(0.015, this.camera.zoom * factor));
    const after = this.toWorld(clientX, clientY);
    this.camera.x += before.x - after.x;
    this.camera.y += before.y - after.y;
  }

  fit(level: Level): void {
    this.camera.zoom = Math.min(this.width / (level.width + 80), this.height / (level.height + 80));
    this.camera.x = -40;
    this.camera.y = -(this.height / this.camera.zoom - level.height) / 2;
  }

  draw(level: Level, selected: Ref | null, grid: number): void {
    const { ctx, camera, dpr } = this;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = '#15171a';
    ctx.fillRect(0, 0, this.width, this.height);
    ctx.setTransform(dpr * camera.zoom, 0, 0, dpr * camera.zoom, -camera.x * camera.zoom * dpr, -camera.y * camera.zoom * dpr);
    const px = 1 / camera.zoom;

    ctx.fillStyle = '#c8d3c8';
    ctx.fillRect(0, 0, level.width, level.height);
    this.drawGrid(level, grid, px);

    for (const ref of allRefs(level)) this.drawObject(level, ref, px);

    // Видимая область 960×540 при центрировании игрока по горизонтали.
    ctx.strokeStyle = 'rgba(40, 90, 200, 0.35)';
    ctx.setLineDash([8 * px, 6 * px]);
    ctx.lineWidth = px;
    ctx.strokeRect(level.spawn.x - 480, (level.height - 540) / 2, 960, 540);
    ctx.setLineDash([]);

    if (selected) this.drawSelection(level, selected, px);
  }

  private drawGrid(level: Level, grid: number, px: number): void {
    if (grid <= 0 || grid * this.camera.zoom < 6) return;
    const { ctx } = this;
    ctx.beginPath();
    const startX = Math.max(0, Math.floor(this.camera.x / grid) * grid);
    const startY = Math.max(0, Math.floor(this.camera.y / grid) * grid);
    const farX = Math.min(level.width, this.camera.x + this.width / this.camera.zoom);
    const farY = Math.min(level.height, this.camera.y + this.height / this.camera.zoom);
    for (let x = startX; x <= farX; x += grid) {
      ctx.moveTo(x, 0);
      ctx.lineTo(x, level.height);
    }
    for (let y = startY; y <= farY; y += grid) {
      ctx.moveTo(0, y);
      ctx.lineTo(level.width, y);
    }
    ctx.strokeStyle = 'rgba(0, 0, 0, 0.07)';
    ctx.lineWidth = px;
    ctx.stroke();
  }

  private drawObject(level: Level, ref: Ref, px: number): void {
    const box = boxOf(level, ref);
    if (!box) return;
    const { ctx } = this;
    const left = box.x - box.width / 2;
    const top = box.y - box.height / 2;
    switch (ref.kind) {
      case 'platform':
        ctx.fillStyle = '#1d2a24';
        ctx.fillRect(left, top, box.width, box.height);
        break;
      case 'hazard': {
        const hazard = level.hazards[ref.index]!;
        ctx.fillStyle = '#7a1f2b';
        if (hazard.type === 'spike') {
          ctx.beginPath();
          const teeth = 5;
          for (let i = 0; i < teeth; i++) {
            const l = left + (i * box.width) / teeth;
            ctx.moveTo(l, top + box.height);
            ctx.lineTo(l + box.width / teeth / 2, top);
            ctx.lineTo(l + box.width / teeth, top + box.height);
          }
          ctx.fill();
        } else {
          ctx.beginPath();
          ctx.arc(box.x, box.y, box.width / 2, 0, Math.PI * 2);
          ctx.fill();
        }
        this.label(hazard.type, box.x, top - 4 * px, px);
        break;
      }
      case 'powerup': {
        const powerup = level.powerups[ref.index]!;
        ctx.fillStyle = hex(POWERUP_COLORS[powerup.type]);
        ctx.beginPath();
        ctx.arc(box.x, box.y, box.width / 2, 0, Math.PI * 2);
        ctx.fill();
        this.label(powerup.type, box.x, top - 4 * px, px);
        break;
      }
      case 'egg': {
        const egg = level.eggs[ref.index]!;
        ctx.fillStyle = '#f3f7ee';
        ctx.strokeStyle = '#1d2a24';
        ctx.lineWidth = px;
        ctx.beginPath();
        ctx.ellipse(box.x, box.y, 7, 9, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        this.label(egg.label, box.x, top - 4 * px, px);
        break;
      }
      case 'spawn':
        ctx.fillStyle = '#121a16';
        ctx.beginPath();
        ctx.arc(box.x, box.y, box.width / 2, 0, Math.PI * 2);
        ctx.fill();
        this.label('spawn', box.x, top - 4 * px, px);
        break;
      case 'portal':
        ctx.strokeStyle = '#2f7d55';
        ctx.lineWidth = 4 * px;
        ctx.strokeRect(left, top, box.width, box.height);
        this.label('portal', box.x, top - 4 * px, px);
        break;
    }
  }

  private drawSelection(level: Level, ref: Ref, px: number): void {
    const box = boxOf(level, ref);
    if (!box) return;
    const { ctx } = this;
    ctx.strokeStyle = '#2b7bff';
    ctx.lineWidth = 2 * px;
    ctx.strokeRect(box.x - box.width / 2 - 2 * px, box.y - box.height / 2 - 2 * px, box.width + 4 * px, box.height + 4 * px);
    if (isResizable(level, ref)) {
      const size = 8 * px;
      ctx.fillStyle = '#2b7bff';
      ctx.fillRect(box.x + box.width / 2 - size / 2, box.y + box.height / 2 - size / 2, size, size);
    }
  }

  private label(text: string, x: number, y: number, px: number): void {
    if (this.camera.zoom < 0.35) return;
    const { ctx } = this;
    ctx.font = `${11 * px}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'bottom';
    ctx.fillStyle = 'rgba(10, 16, 14, 0.75)';
    ctx.fillText(text, x, y);
  }
}
