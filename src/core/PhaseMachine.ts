export type GamePhase = 'playing' | 'dying' | 'complete';

/** Явные состояния сцены вместо набора булевых флагов finished/respawning. */
export class PhaseMachine<P extends string> {
  private current: P;

  constructor(
    initial: P,
    private readonly onChange?: (next: P, previous: P) => void,
  ) {
    this.current = initial;
  }

  get phase(): P {
    return this.current;
  }

  is(phase: P): boolean {
    return this.current === phase;
  }

  set(phase: P): boolean {
    if (phase === this.current) return false;
    const previous = this.current;
    this.current = phase;
    this.onChange?.(phase, previous);
    return true;
  }
}
