/** Минимальный замер стоимости шага физики и длительности кадра. */
export class PerformanceMonitor {
  private physicsMs = 0;
  private frameMs = 0;
  private samples = 0;

  sample(physicsMs: number, frameMs: number): void {
    this.physicsMs = physicsMs;
    this.frameMs = frameMs;
    this.samples += 1;
  }

  get lastPhysicsMs(): number {
    return this.physicsMs;
  }

  get lastFrameMs(): number {
    return this.frameMs;
  }

  get sampleCount(): number {
    return this.samples;
  }

  reset(): void {
    this.physicsMs = 0;
    this.frameMs = 0;
    this.samples = 0;
  }
}
