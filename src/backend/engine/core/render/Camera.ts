import { clamp, frameLerp, lerp } from '../math';

export interface Point {
  x: number;
  y: number;
}

export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

/**
 * 2D-камера без зависимостей от рендера (тестируется в node).
 * Семантика повторяет камеру Phaser, на которой настраивалось ощущение полёта:
 * - scrollX/scrollY — левый верхний угол вида при zoom = 1;
 * - zoom масштабирует вокруг центра вида;
 * - follow с lerp и мёртвой зоной (в мировых единицах, центр на камере);
 * - followOffset вычитается из позиции цели;
 * - bounds ограничивают видимую область с учётом zoom.
 */
export class Camera {
  scrollX = 0;
  scrollY = 0;
  zoom = 1;
  readonly followOffset: Point = { x: 0, y: 0 };
  readonly lerp: Point = { x: 1, y: 1 };
  readonly shakeOffset: Point = { x: 0, y: 0 };
  private bounds: Rect | null = null;
  private deadzone: { width: number; height: number } | null = null;
  private target: Point | null = null;
  private shakeLeft = 0;
  private shakeIntensityX = 0;
  private shakeIntensityY = 0;

  constructor(
    public viewWidth: number,
    public viewHeight: number,
    private readonly random: () => number = Math.random,
  ) {}

  setView(width: number, height: number): void {
    this.viewWidth = Math.max(1, width);
    this.viewHeight = Math.max(1, height);
  }

  setBounds(x: number, y: number, width: number, height: number): void {
    this.bounds = { x, y, width, height };
  }

  clearBounds(): void {
    this.bounds = null;
  }

  setDeadzone(width: number, height: number): void {
    this.deadzone = { width: Math.max(0, width), height: Math.max(0, height) };
  }

  clearDeadzone(): void {
    this.deadzone = null;
  }

  /** Следовать за точкой; объект читается каждый кадр, его можно менять. */
  startFollow(target: Point, lerpX = 1, lerpY = lerpX): void {
    this.target = target;
    this.lerp.x = lerpX;
    this.lerp.y = lerpY;
    this.snapToTarget();
  }

  stopFollow(): void {
    this.target = null;
  }

  snapToTarget(): void {
    if (!this.target) return;
    this.scrollX = this.target.x - this.followOffset.x - this.viewWidth / 2;
    this.scrollY = this.target.y - this.followOffset.y - this.viewHeight / 2;
    this.clampToBounds();
  }

  shake(durationMs: number, intensityX: number, intensityY = intensityX): void {
    this.shakeLeft = Math.max(this.shakeLeft, durationMs);
    this.shakeIntensityX = Math.max(this.shakeIntensityX, intensityX);
    this.shakeIntensityY = Math.max(this.shakeIntensityY, intensityY);
  }

  update(deltaMs: number): void {
    const target = this.target;
    if (target) {
      const kx = frameLerp(this.lerp.x, deltaMs);
      const ky = frameLerp(this.lerp.y, deltaMs);
      const fx = target.x - this.followOffset.x;
      const fy = target.y - this.followOffset.y;
      const dz = this.deadzone;
      if (dz) {
        const left = this.centerX - dz.width / 2;
        const top = this.centerY - dz.height / 2;
        if (fx < left) this.scrollX = lerp(this.scrollX, this.scrollX - (left - fx), kx);
        else if (fx > left + dz.width) this.scrollX = lerp(this.scrollX, this.scrollX + (fx - left - dz.width), kx);
        if (fy < top) this.scrollY = lerp(this.scrollY, this.scrollY - (top - fy), ky);
        else if (fy > top + dz.height) this.scrollY = lerp(this.scrollY, this.scrollY + (fy - top - dz.height), ky);
      } else {
        this.scrollX = lerp(this.scrollX, fx - this.viewWidth / 2, kx);
        this.scrollY = lerp(this.scrollY, fy - this.viewHeight / 2, ky);
      }
    }
    this.clampToBounds();

    if (this.shakeLeft > 0) {
      this.shakeLeft -= deltaMs;
      const amountX = this.shakeIntensityX * this.viewWidth * this.zoom;
      const amountY = this.shakeIntensityY * this.viewHeight * this.zoom;
      this.shakeOffset.x = (this.random() * 2 - 1) * amountX;
      this.shakeOffset.y = (this.random() * 2 - 1) * amountY;
      if (this.shakeLeft <= 0) {
        this.shakeLeft = 0;
        this.shakeIntensityX = this.shakeIntensityY = 0;
        this.shakeOffset.x = this.shakeOffset.y = 0;
      }
    }
  }

  get centerX(): number {
    return this.scrollX + this.viewWidth / 2;
  }

  get centerY(): number {
    return this.scrollY + this.viewHeight / 2;
  }

  /** Видимая область мира с учётом zoom. */
  get worldView(): Rect {
    const width = this.viewWidth / this.zoom;
    const height = this.viewHeight / this.zoom;
    return { x: this.centerX - width / 2, y: this.centerY - height / 2, width, height };
  }

  /**
   * Мир → экран (логические пиксели вида). factor < 1 — дальний параллакс,
   * > 1 — передний план, 0 — неподвижный слой.
   */
  worldToScreen(x: number, y: number, factor = 1, out: Point = { x: 0, y: 0 }): Point {
    const ox = this.viewWidth / 2;
    const oy = this.viewHeight / 2;
    out.x = (x - this.scrollX * factor - ox) * this.zoom + ox + this.shakeOffset.x;
    out.y = (y - this.scrollY * factor - oy) * this.zoom + oy + this.shakeOffset.y;
    return out;
  }

  screenToWorld(x: number, y: number, out: Point = { x: 0, y: 0 }): Point {
    const ox = this.viewWidth / 2;
    const oy = this.viewHeight / 2;
    out.x = (x - this.shakeOffset.x - ox) / this.zoom + ox + this.scrollX;
    out.y = (y - this.shakeOffset.y - oy) / this.zoom + oy + this.scrollY;
    return out;
  }

  /** Трансформ контейнера слоя (position/scale) для заданного factor. */
  layerTransform(factor: number): { x: number; y: number; scale: number } {
    const p = this.worldToScreen(0, 0, factor);
    return { x: p.x, y: p.y, scale: this.zoom };
  }

  private clampToBounds(): void {
    const b = this.bounds;
    if (!b) return;
    const displayWidth = this.viewWidth / this.zoom;
    const displayHeight = this.viewHeight / this.zoom;
    const minX = b.x + (displayWidth - this.viewWidth) / 2;
    const maxX = Math.max(minX, minX + b.width - displayWidth);
    const minY = b.y + (displayHeight - this.viewHeight) / 2;
    const maxY = Math.max(minY, minY + b.height - displayHeight);
    this.scrollX = clamp(this.scrollX, minX, maxX);
    this.scrollY = clamp(this.scrollY, minY, maxY);
  }
}
