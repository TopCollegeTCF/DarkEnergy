import type { Engine } from '../Engine';
import { SceneContext, type Scene } from './Scene';

type SceneFactory = () => Scene;

interface Running {
  key: string;
  scene: Scene;
  ctx: SceneContext;
}

type Operation = { type: 'start' | 'stop' | 'restart'; key: string };

/**
 * Менеджер сцен. Несколько сцен работают одновременно (Game + HUD), порядок
 * обновления — порядок запуска. start/stop/restart внутри update выполняются
 * после текущего кадра, чтобы сцена не уничтожалась посреди своего же цикла.
 */
export class SceneManager {
  private readonly factories = new Map<string, SceneFactory>();
  private running: Running[] = [];
  private pending: Operation[] = [];
  private updating = false;
  private flushing = false;

  constructor(private readonly engine: Engine) {}

  register(key: string, factory: SceneFactory): this {
    this.factories.set(key, factory);
    return this;
  }

  isRunning(key: string): boolean {
    return this.running.some((entry) => entry.key === key);
  }

  get activeKeys(): string[] {
    return this.running.map((entry) => entry.key);
  }

  start(key: string): void {
    this.enqueue({ type: 'start', key });
  }

  stop(key: string): void {
    this.enqueue({ type: 'stop', key });
  }

  restart(key: string): void {
    this.enqueue({ type: 'restart', key });
  }

  fixedUpdate(stepMs: number, step: number): void {
    this.each((entry) => { if (!entry.ctx.paused) entry.scene.fixedUpdate?.(stepMs, step); });
  }

  update(deltaMs: number, alpha: number): void {
    this.each((entry) => {
      if (entry.ctx.paused) return;
      const animationDelta = deltaMs * entry.ctx.animationRate;
      entry.ctx.scheduler.update(animationDelta);
      entry.scene.update?.(animationDelta, alpha);
    });
  }

  destroy(): void {
    [...this.running].reverse().forEach((entry) => this.teardown(entry));
    this.running = [];
    this.pending = [];
  }

  private each(visit: (entry: Running) => void): void {
    this.updating = true;
    try {
      for (const entry of this.running) visit(entry);
    } finally {
      this.updating = false;
    }
    this.flush();
  }

  private enqueue(operation: Operation): void {
    this.pending.push(operation);
    if (!this.updating && !this.flushing) this.flush();
  }

  private flush(): void {
    if (this.flushing) return;
    this.flushing = true;
    try {
      this.drain();
    } finally {
      this.flushing = false;
    }
  }

  private drain(): void {
    while (this.pending.length) {
      const operation = this.pending.shift()!;
      const index = this.running.findIndex((entry) => entry.key === operation.key);
      const existing = index >= 0 ? this.running[index] : undefined;
      if (operation.type === 'stop') {
        if (existing) {
          this.teardown(existing);
          this.running.splice(index, 1);
        }
        continue;
      }
      if (operation.type === 'start' && existing) continue;
      if (existing) this.teardown(existing);
      const entry = this.create(operation.key);
      if (existing) this.running[index] = entry;
      else this.running.push(entry);
    }
  }

  private create(key: string): Running {
    const factory = this.factories.get(key);
    if (!factory) throw new Error(`Scene is not registered: ${key}`);
    const scene = factory();
    const ctx = new SceneContext(this.engine, this, key);
    scene.create(ctx);
    return { key, scene, ctx };
  }

  private teardown(entry: Running): void {
    entry.scene.destroy?.();
    entry.ctx.dispose();
  }
}
