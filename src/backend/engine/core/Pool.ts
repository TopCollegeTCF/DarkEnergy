export interface PoolHooks<T, A extends unknown[]> {
  /** Создать новый объект, когда в пуле пусто. */
  create: (...args: A) => T;
  /** Подготовить объект из пула к повторному использованию. */
  reset: (item: T, ...args: A) => void;
  /** Спрятать объект при возврате в пул (выключить тело, скрыть спрайт). */
  release?: (item: T) => void;
  /** Уничтожить объект при destroy(). */
  dispose?: (item: T) => void;
}

/**
 * Пул объектов: убирает аллокации и создание тел Rapier/спрайтов Pixi
 * в горячем цикле (клоны, вспышки, осколки). `limit` ограничивает число
 * одновременно активных объектов.
 */
export class Pool<T, A extends unknown[] = []> {
  private readonly free: T[] = [];
  private readonly used = new Set<T>();

  constructor(
    private readonly hooks: PoolHooks<T, A>,
    readonly limit = Infinity,
  ) {}

  get activeCount(): number {
    return this.used.size;
  }

  get freeCount(): number {
    return this.free.length;
  }

  get canAcquire(): boolean {
    return this.used.size < this.limit;
  }

  /** Возвращает null, если достигнут лимит активных объектов. */
  acquire(...args: A): T | null {
    if (!this.canAcquire) return null;
    const reused = this.free.pop();
    let item: T;
    if (reused === undefined) {
      item = this.hooks.create(...args);
    } else {
      item = reused;
      this.hooks.reset(item, ...args);
    }
    this.used.add(item);
    return item;
  }

  release(item: T): boolean {
    if (!this.used.delete(item)) return false;
    this.hooks.release?.(item);
    this.free.push(item);
    return true;
  }

  /** Заранее создать объекты, чтобы первый спавн не тормозил кадр. */
  prewarm(count: number, ...args: A): void {
    const items: T[] = [];
    for (let i = 0; i < count && this.canAcquire; i++) {
      const item = this.acquire(...args);
      if (item !== null) items.push(item);
    }
    items.forEach((item) => this.release(item));
  }

  destroy(): void {
    const dispose = this.hooks.dispose;
    if (dispose) {
      this.used.forEach(dispose);
      this.free.forEach(dispose);
    }
    this.used.clear();
    this.free.length = 0;
  }
}
