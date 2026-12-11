import { Container } from 'pixi.js';
import type { Camera } from './Camera';

/** Встроенные слои в порядке отрисовки (снизу вверх). */
export const SCENE_LAYERS = ['sky', 'terrain', 'items', 'actors', 'fx', 'foreground'] as const;
export const OVERLAY_LAYERS = ['hud', 'debug'] as const;
export type BuiltinLayer = (typeof SCENE_LAYERS)[number] | (typeof OVERLAY_LAYERS)[number];

export type LayerSpace = 'world' | 'screen';

export interface LayerConfig {
  space: LayerSpace;
  /** Скорость слоя относительно камеры: 1 — мир, <1 — дальний план, >1 — ближний. */
  factor?: number;
  /** Вызывается каждый кадр после расчёта трансформа (туман, тайлинг). */
  update?: (camera: Camera, timeSeconds: number) => void;
}

interface LayerEntry {
  name: string;
  container: Container;
  space: LayerSpace;
  factor: number;
  update: LayerConfig['update'];
}

const BUILTIN: Record<BuiltinLayer, LayerConfig> = {
  sky: { space: 'screen' },
  terrain: { space: 'world' },
  items: { space: 'world' },
  actors: { space: 'world' },
  fx: { space: 'world' },
  foreground: { space: 'world', factor: 1 },
  hud: { space: 'screen' },
  debug: { space: 'screen' },
};

/**
 * Стек слоёв. Мировые слои двигаются камерой с учётом factor (параллакс),
 * экранные — нет. Слои сцены рендерятся под пост-обработкой, слои
 * overlay (HUD, debug) — поверх неё и не размываются фильтрами.
 */
export class Layers {
  private readonly entries = new Map<string, LayerEntry>();

  constructor(
    readonly sceneRoot: Container,
    readonly overlayRoot: Container,
  ) {
    for (const name of SCENE_LAYERS) this.create(name, BUILTIN[name], sceneRoot);
    for (const name of OVERLAY_LAYERS) this.create(name, BUILTIN[name], overlayRoot);
  }

  get(name: BuiltinLayer | (string & {})): Container {
    const entry = this.entries.get(name);
    if (!entry) throw new Error(`Unknown layer: ${name}`);
    return entry.container;
  }

  has(name: string): boolean {
    return this.entries.has(name);
  }

  /** Добавить слой сцены (обычно параллакс) перед существующим слоем. */
  add(name: string, config: LayerConfig, before: BuiltinLayer | (string & {}) = 'terrain'): Container {
    if (this.entries.has(name)) throw new Error(`Layer already exists: ${name}`);
    const anchor = this.entries.get(before);
    const parent = anchor?.container.parent ?? this.sceneRoot;
    const entry = this.create(name, config, parent);
    if (anchor) parent.addChildAt(entry.container, parent.getChildIndex(anchor.container));
    return entry.container;
  }

  remove(name: string): void {
    if ((SCENE_LAYERS as readonly string[]).includes(name) || (OVERLAY_LAYERS as readonly string[]).includes(name)) {
      throw new Error(`Builtin layer cannot be removed: ${name}`);
    }
    const entry = this.entries.get(name);
    if (!entry) return;
    this.entries.delete(name);
    entry.container.destroy({ children: true });
  }

  /** Применить камеру ко всем мировым слоям. */
  apply(camera: Camera, timeSeconds: number): void {
    for (const entry of this.entries.values()) {
      if (entry.space === 'world') {
        const t = camera.layerTransform(entry.factor);
        entry.container.position.set(t.x, t.y);
        entry.container.scale.set(t.scale);
      }
      entry.update?.(camera, timeSeconds);
    }
  }

  private create(name: string, config: LayerConfig, parent: Container): LayerEntry {
    const container = new Container();
    container.label = `layer:${name}`;
    // Порядок внутри слоя — zIndex (как depth у Phaser); сортировка только при изменении.
    container.sortableChildren = true;
    parent.addChild(container);
    const entry: LayerEntry = {
      name,
      container,
      space: config.space,
      factor: config.factor ?? 1,
      update: config.update,
    };
    this.entries.set(name, entry);
    return entry;
  }
}
