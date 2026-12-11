import type { Container } from 'pixi.js';
import type { Engine } from '../Engine';
import type { GameEvents } from '../Events';
import type { BuiltinLayer } from '../render/Layers';
import { Scheduler } from '../Scheduler';
import type { SceneManager } from './SceneManager';

/**
 * Сцена: create → (fixedUpdate × N шагов, update) каждый кадр → destroy.
 * fixedUpdate вызывается с фиксированным шагом 60 Гц, update — раз в
 * кадр с коэффициентом интерполяции alpha для плавного рендера.
 */
export interface Scene {
  create(ctx: SceneContext): void;
  fixedUpdate?(stepMs: number, step: number): void;
  update?(deltaMs: number, alpha: number): void;
  destroy?(): void;
}

/**
 * Всё, что сцена создаёт через контекст, освобождается при её остановке
 * или перезапуске: объекты Pixi, подписки, таймеры, tween'ы.
 */
export class SceneContext {
  readonly scheduler = new Scheduler();
  private disposers: (() => void)[] = [];

  constructor(
    readonly engine: Engine,
    readonly scenes: SceneManager,
    readonly key: string,
  ) {}

  /** Добавить объект в слой; он будет уничтожен вместе со сценой. */
  add<T extends Container>(layer: BuiltinLayer | (string & {}), object: T): T {
    this.engine.renderer.layers.get(layer).addChild(object);
    this.onDispose(() => {
      if (!object.destroyed) object.destroy({ children: true });
    });
    return object;
  }

  /** Зарегистрировать освобождение ресурса (отписка, удаление слоя…). */
  onDispose(dispose: () => void): void {
    this.disposers.push(dispose);
  }

  listen<K extends keyof GameEvents>(type: K, callback: (data: GameEvents[K]) => void): void {
    this.onDispose(this.engine.events.on(type, callback));
  }

  restart(): void {
    this.scenes.restart(this.key);
  }

  dispose(): void {
    const disposers = this.disposers;
    this.disposers = [];
    for (let i = disposers.length - 1; i >= 0; i--) disposers[i]?.();
    this.scheduler.clear();
  }
}
