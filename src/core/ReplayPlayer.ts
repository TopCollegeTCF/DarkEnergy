import type { FlapController } from './FlapController';
import type { InputEvent, ReplayData } from './Replay';

/**
 * Проигрывает записанный ввод по номерам шагов. update(step) кладёт в
 * очередь Input события шага `step`; очередь применяется в beginStep,
 * поэтому вызывать нужно до начала этого шага — в конце fixedUpdate
 * предыдущего шага (update(currentStep + 1)) и один раз при старте (update(0)).
 */
export class ReplayPlayer {
  private cursor = 0;
  private readonly events: InputEvent[];

  constructor(
    private readonly controller: FlapController,
    data: ReplayData,
  ) {
    this.events = [...data.events].sort((a, b) => a.step - b.step);
  }

  get finished(): boolean {
    return this.cursor >= this.events.length;
  }

  update(step: number): void {
    while (this.cursor < this.events.length) {
      const event = this.events[this.cursor];
      if (!event || event.step > step) break;
      if (event.action === 'down') this.controller.injectDown();
      else this.controller.injectUp();
      this.cursor += 1;
    }
  }

  rewind(): void {
    this.cursor = 0;
  }
}
