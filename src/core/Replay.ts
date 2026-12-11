export type InputAction = 'down' | 'up';

export interface InputEvent {
  /** Номер фиксированного шага (60 Гц), на котором событие применено. */
  step: number;
  action: InputAction;
}

export interface ReplayData {
  version: 2;
  levelId: string;
  seed: number;
  events: InputEvent[];
}

/**
 * Запись ввода для воспроизводимых багов физики. Время — номер шага
 * PhysicsClock, а не миллисекунды: при фиксированном шаге и
 * детерминированной сборке Rapier один и тот же replay даёт ту же траекторию.
 */
export class ReplayRecorder {
  private readonly events: InputEvent[] = [];

  constructor(private readonly currentStep: () => number) {}

  record(action: InputAction): void {
    this.events.push({ step: Math.round(this.currentStep()), action });
  }

  get count(): number {
    return this.events.length;
  }

  snapshot(): InputEvent[] {
    return this.events.map((event) => ({ ...event }));
  }

  export(levelId: string, seed: number): ReplayData {
    return { version: 2, levelId, seed, events: this.snapshot() };
  }

  reset(): void {
    this.events.length = 0;
  }
}
