/** Замер кадра: стоимость фиксированных шагов, рендера и сглаженный FPS. */
export class PerformanceMonitor {
  private physicsMs = 0;
  private renderMs = 0;
  private frameMs = 0;
  private averageFrameMs = 1000 / 60;
  private samples = 0;
  steps = 0;

  sample(physicsMs: number, renderMs: number, frameMs: number, steps: number): void {
    this.physicsMs = physicsMs;
    this.renderMs = renderMs;
    this.frameMs = frameMs;
    this.steps = steps;
    // Экспоненциальное среднее примерно по последним 30 кадрам.
    this.averageFrameMs += (frameMs - this.averageFrameMs) * 0.066;
    this.samples += 1;
  }

  get lastPhysicsMs(): number {
    return this.physicsMs;
  }

  get lastRenderMs(): number {
    return this.renderMs;
  }

  get lastFrameMs(): number {
    return this.frameMs;
  }

  get fps(): number {
    return this.averageFrameMs > 0 ? 1000 / this.averageFrameMs : 0;
  }

  get sampleCount(): number {
    return this.samples;
  }

  reset(): void {
    this.physicsMs = this.renderMs = this.frameMs = 0;
    this.averageFrameMs = 1000 / 60;
    this.samples = this.steps = 0;
  }
}
