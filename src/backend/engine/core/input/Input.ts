export interface ActionBinding {
  /** KeyboardEvent.code: 'Space', 'KeyR', 'F1'… */
  keys?: readonly string[];
  /** Любое касание/клик по игровому полю. */
  pointer?: boolean;
}

export type InputBindings<A extends string> = Record<A, ActionBinding>;

interface RawEvent<A extends string> {
  action: A;
  source: string;
  down: boolean;
}

interface ActionState {
  sources: Set<string>;
  pressed: boolean;
  released: boolean;
}

function belongsToUi(target: EventTarget | null): boolean {
  return Boolean(target && 'closest' in target && typeof target.closest === 'function' &&
    target.closest('button, a[href], input, select, textarea, [contenteditable]:not([contenteditable="false"]), [role="button"], [data-game-ui]'));
}

/**
 * Ввод с привязкой к действиям. DOM-события копятся в очереди и применяются
 * в начале фиксированного шага (beginStep), поэтому геймплей видит ввод
 * детерминированно — по номеру шага, а не по времени кадра. Это и делает
 * replay воспроизводимым. Для UI-действий (F1, полноэкранный режим) есть
 * мгновенные колбэки onPress — они вызываются прямо из обработчика DOM,
 * пока жест пользователя ещё активен.
 */
export class Input<A extends string = string> {
  private readonly states = new Map<A, ActionState>();
  private readonly keyToActions = new Map<string, A[]>();
  private readonly pointerActions: A[] = [];
  private readonly listeners = new Map<A, Set<() => void>>();
  private queue: RawEvent<A>[] = [];
  private element: HTMLElement | null = null;
  private target: Window | null = null;
  private enabled = true;
  /** Сколько сырых событий пришло (для debug-overlay). */
  eventCount = 0;

  constructor(bindings: InputBindings<A>) {
    for (const action of Object.keys(bindings) as A[]) {
      const binding = bindings[action];
      this.states.set(action, { sources: new Set(), pressed: false, released: false });
      for (const code of binding.keys ?? []) {
        const list = this.keyToActions.get(code) ?? [];
        list.push(action);
        this.keyToActions.set(code, list);
      }
      if (binding.pointer) this.pointerActions.push(action);
    }
  }

  attach(element: HTMLElement, target: Window = window): void {
    this.detach();
    this.element = element;
    this.target = target;
    element.addEventListener('pointerdown', this.onPointerDown);
    element.addEventListener('contextmenu', this.onContextMenu);
    target.addEventListener('pointerup', this.onPointerUp);
    target.addEventListener('pointercancel', this.onPointerUp);
    target.addEventListener('keydown', this.onKeyDown);
    target.addEventListener('keyup', this.onKeyUp);
    target.addEventListener('blur', this.onBlur);
    target.document.addEventListener('visibilitychange', this.onVisibility);
  }

  detach(): void {
    const { element, target } = this;
    if (element) {
      element.removeEventListener('pointerdown', this.onPointerDown);
      element.removeEventListener('contextmenu', this.onContextMenu);
    }
    if (target) {
      target.removeEventListener('pointerup', this.onPointerUp);
      target.removeEventListener('pointercancel', this.onPointerUp);
      target.removeEventListener('keydown', this.onKeyDown);
      target.removeEventListener('keyup', this.onKeyUp);
      target.removeEventListener('blur', this.onBlur);
      target.document.removeEventListener('visibilitychange', this.onVisibility);
    }
    this.element = null;
    this.target = null;
  }

  /** Синтетический ввод (replay, тесты, экранные кнопки). */
  inject(action: A, down: boolean, source = 'synthetic'): void {
    this.push({ action, source, down });
  }

  /** Применить накопленные события. Вызывается GameLoop перед каждым шагом. */
  beginStep(): void {
    if (!this.queue.length) return;
    const queue = this.queue;
    this.queue = [];
    for (const event of queue) {
      const state = this.states.get(event.action);
      if (!state) continue;
      const wasHeld = state.sources.size > 0;
      if (event.down) state.sources.add(event.source);
      else state.sources.delete(event.source);
      const isHeld = state.sources.size > 0;
      if (!wasHeld && isHeld) state.pressed = true;
      if (wasHeld && !isHeld) state.released = true;
    }
  }

  /** Сбросить флаги «нажато/отпущено в этом шаге». */
  endStep(): void {
    for (const state of this.states.values()) {
      state.pressed = false;
      state.released = false;
    }
  }

  held(action: A): boolean {
    return (this.states.get(action)?.sources.size ?? 0) > 0;
  }

  pressed(action: A): boolean {
    return this.states.get(action)?.pressed ?? false;
  }

  released(action: A): boolean {
    return this.states.get(action)?.released ?? false;
  }

  /** Мгновенный колбэк на нажатие (UI). Возвращает функцию отписки. */
  onPress(action: A, callback: () => void): () => void {
    let set = this.listeners.get(action);
    if (!set) {
      set = new Set();
      this.listeners.set(action, set);
    }
    set.add(callback);
    return () => set.delete(callback);
  }

  /** Отпустить всё удерживаемое (потеря фокуса, пауза, смена сцены). */
  releaseAll(): void {
    // Drop unresolved presses as well as releasing sources committed in an earlier step.
    this.queue = [];
    for (const [action, state] of this.states) {
      for (const source of state.sources) this.queue.push({ action, source, down: false });
    }
  }

  releaseAction(action: A): void {
    this.queue = this.queue.filter((event) => event.action !== action);
    const state = this.states.get(action);
    if (!state) return;
    state.pressed = false;
    for (const source of state.sources) this.queue.push({ action, source, down: false });
  }

  setEnabled(enabled: boolean): void {
    if (!enabled) this.releaseAll();
    this.enabled = enabled;
  }

  get isEnabled(): boolean {
    return this.enabled;
  }

  destroy(): void {
    this.detach();
    this.listeners.clear();
    this.queue = [];
  }

  private push(event: RawEvent<A>): void {
    if (!this.enabled && event.down) return;
    this.eventCount += 1;
    this.queue.push(event);
    if (event.down) {
      // A restart replaces its own binding while it runs; don't dispatch to the new scene.
      for (const callback of [...(this.listeners.get(event.action) ?? [])]) callback();
    }
  }

  private readonly onPointerDown = (event: PointerEvent): void => {
    if (event.button > 0) return;
    for (const action of this.pointerActions) {
      this.push({ action, source: `pointer:${event.pointerId}`, down: true });
    }
  };

  private readonly onPointerUp = (event: PointerEvent): void => {
    for (const action of this.pointerActions) {
      this.push({ action, source: `pointer:${event.pointerId}`, down: false });
    }
  };

  private readonly onKeyDown = (event: KeyboardEvent): void => {
    const actions = this.keyToActions.get(event.code);
    // Сочетания с модификаторами (Ctrl+R, Ctrl+F…) остаются браузеру.
    if (!this.enabled || !actions || event.defaultPrevented || belongsToUi(event.target) ||
      event.metaKey || event.ctrlKey || event.altKey) return;
    event.preventDefault();
    if (event.repeat) return;
    for (const action of actions) this.push({ action, source: `key:${event.code}`, down: true });
  };

  private readonly onKeyUp = (event: KeyboardEvent): void => {
    const actions = this.keyToActions.get(event.code);
    if (!actions) return;
    for (const action of actions) this.push({ action, source: `key:${event.code}`, down: false });
  };

  private readonly onContextMenu = (event: Event): void => event.preventDefault();

  private readonly onBlur = (): void => this.releaseAll();

  private readonly onVisibility = (): void => {
    if (this.target?.document.visibilityState === 'hidden') this.releaseAll();
  };
}
