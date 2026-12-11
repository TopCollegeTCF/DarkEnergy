export type InputAction = 'down' | 'up';

export interface InputEvent {
  t: number;
  action: InputAction;
}

export interface ReplayData {
  levelId: string;
  seed: number;
  events: InputEvent[];
}

/** Запись ввода для воспроизводимых багов физики. Время берётся из сцены. */
export class ReplayRecorder {
  private readonly events: InputEvent[] = [];

  constructor(private readonly now: () => number) {}

  record(action: InputAction): void {
    this.events.push({ t: Math.round(this.now()), action });
  }

  get count(): number {
    return this.events.length;
  }

  snapshot(): readonly InputEvent[] {
    return this.events.map((event) => ({ ...event }));
  }

  export(levelId: string, seed: number): ReplayData {
    return { levelId, seed, events: this.snapshot() as InputEvent[] };
  }

  reset(): void {
    this.events.length = 0;
  }
}
