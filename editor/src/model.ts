import {
  HAZARD_TYPES, POWER_UP_TYPES, type HazardType, type Level, type PowerUpType,
} from '../../src/game/levels/schema';

/**
 * Модель редактора без DOM: выбор, перемещение, изменение размеров,
 * добавление/удаление объектов и история. Тестируется в node.
 */

export type Kind = 'platform' | 'hazard' | 'powerup' | 'egg' | 'spawn' | 'portal';

export interface Ref {
  kind: Kind;
  index: number;
}

export interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}

export type Tool =
  | { kind: 'select' }
  | { kind: 'platform' }
  | { kind: 'hazard'; type: HazardType }
  | { kind: 'powerup'; type: PowerUpType }
  | { kind: 'egg' }
  | { kind: 'spawn' }
  | { kind: 'portal' };

export const PORTAL_SIZE = { width: 44, height: 60 } as const;
export const PICKUP_SIZE = 24;
export const SPAWN_SIZE = 28;
const DEFAULT_HAZARD = 40;
const MIN_SIZE = 4;

export const isHazardType = (value: string): value is HazardType => (HAZARD_TYPES as readonly string[]).includes(value);
export const isPowerUpType = (value: string): value is PowerUpType => (POWER_UP_TYPES as readonly string[]).includes(value);

export function createEmptyLevel(id = 'level-new'): Level {
  return {
    id,
    name: 'Новый уровень',
    theme: 'dawn',
    width: 3200,
    height: 540,
    spawn: { x: 120, y: 180 },
    portal: { x: 3060, y: 390 },
    platforms: [{ type: 'platform', x: 1600, y: 520, width: 3200, height: 80 }],
    hazards: [],
    powerups: [],
    eggs: [],
  };
}

export function cloneLevel(level: Level): Level {
  return structuredClone(level);
}

/** When the route gets shorter, keep its two essential markers within it. */
export function resizeLevel(level: Level, width: number, height: number): void {
  level.width = width;
  level.height = height;
  for (const point of [level.spawn, level.portal]) {
    if (point.x > width) point.x = Math.max(0, width - Math.min(20, width / 4));
    if (point.y > height) point.y = Math.max(0, height - Math.min(20, height / 4));
  }
}

export function snap(value: number, grid: number): number {
  return grid > 0 ? Math.round(value / grid) * grid : value;
}

export function sameRef(a: Ref | null, b: Ref | null): boolean {
  return a === b || (a !== null && b !== null && a.kind === b.kind && a.index === b.index);
}

/** Габариты объекта, центр — (x, y), как в JSON уровня и в Rapier. */
export function boxOf(level: Level, ref: Ref): Box | null {
  switch (ref.kind) {
    case 'platform': {
      const p = level.platforms[ref.index];
      return p ? { x: p.x, y: p.y, width: p.width, height: p.height } : null;
    }
    case 'hazard': {
      const h = level.hazards[ref.index];
      if (!h) return null;
      const width = h.width ?? DEFAULT_HAZARD;
      const height = h.height ?? DEFAULT_HAZARD;
      if (h.type === 'spike') return { x: h.x, y: h.y, width, height };
      const d = Math.max(width, height);
      return { x: h.x, y: h.y, width: d, height: d };
    }
    case 'powerup': {
      const p = level.powerups[ref.index];
      const size = p?.radius === undefined ? PICKUP_SIZE : p.radius * 2;
      return p ? { x: p.x, y: p.y, width: size, height: size } : null;
    }
    case 'egg': {
      const e = level.eggs[ref.index];
      return e ? { x: e.x, y: e.y, width: PICKUP_SIZE, height: PICKUP_SIZE } : null;
    }
    case 'spawn':
      return { x: level.spawn.x, y: level.spawn.y, width: SPAWN_SIZE, height: SPAWN_SIZE };
    case 'portal':
      return { x: level.portal.x, y: level.portal.y, ...PORTAL_SIZE };
  }
}

function contains(box: Box, x: number, y: number, pad = 0): boolean {
  return Math.abs(x - box.x) <= box.width / 2 + pad && Math.abs(y - box.y) <= box.height / 2 + pad;
}

/** Все объекты в порядке отрисовки (снизу вверх). */
export function allRefs(level: Level): Ref[] {
  return [
    ...level.platforms.map((_, index): Ref => ({ kind: 'platform', index })),
    ...level.hazards.map((_, index): Ref => ({ kind: 'hazard', index })),
    ...level.powerups.map((_, index): Ref => ({ kind: 'powerup', index })),
    ...level.eggs.map((_, index): Ref => ({ kind: 'egg', index })),
    { kind: 'portal', index: 0 },
    { kind: 'spawn', index: 0 },
  ];
}

/** Верхний объект под точкой. `pad` — допуск в мировых единицах (для мелких объектов). */
export function hitTest(level: Level, x: number, y: number, pad = 0): Ref | null {
  const refs = allRefs(level);
  for (let i = refs.length - 1; i >= 0; i--) {
    const ref = refs[i]!;
    const box = boxOf(level, ref);
    if (box && contains(box, x, y, ref.kind === 'platform' ? 0 : pad)) return ref;
  }
  return null;
}

export function isResizable(level: Level, ref: Ref): boolean {
  return ref.kind === 'platform' || (ref.kind === 'hazard' && level.hazards[ref.index] !== undefined);
}

/** Ручка изменения размера в правом нижнем углу. */
export function hitResizeHandle(level: Level, ref: Ref, x: number, y: number, tolerance: number): boolean {
  if (!isResizable(level, ref)) return false;
  const box = boxOf(level, ref);
  if (!box) return false;
  const hx = box.x + box.width / 2;
  const hy = box.y + box.height / 2;
  return Math.abs(x - hx) <= tolerance && Math.abs(y - hy) <= tolerance;
}

export function moveTo(level: Level, ref: Ref, x: number, y: number): void {
  const target =
    ref.kind === 'platform' ? level.platforms[ref.index]
      : ref.kind === 'hazard' ? level.hazards[ref.index]
        : ref.kind === 'powerup' ? level.powerups[ref.index]
          : ref.kind === 'egg' ? level.eggs[ref.index]
            : ref.kind === 'spawn' ? level.spawn
              : level.portal;
  if (!target) return;
  target.x = Math.round(x);
  target.y = Math.round(y);
}

/** Изменить размер, сохраняя левый верхний угол (тянем правый нижний). */
export function resizeFromCorner(level: Level, ref: Ref, cornerX: number, cornerY: number): void {
  const box = boxOf(level, ref);
  if (!box || !isResizable(level, ref)) return;
  const left = box.x - box.width / 2;
  const top = box.y - box.height / 2;
  const width = Math.max(MIN_SIZE, Math.round(cornerX - left));
  const height = Math.max(MIN_SIZE, Math.round(cornerY - top));
  const target = ref.kind === 'platform' ? level.platforms[ref.index] : level.hazards[ref.index];
  if (!target) return;
  target.width = width;
  target.height = height;
  target.x = Math.round(left + width / 2);
  target.y = Math.round(top + height / 2);
}

function nextEggId(level: Level): string {
  const used = new Set(level.eggs.map((egg) => egg.id));
  let n = level.eggs.length + 1;
  while (used.has(`egg-${n}`)) n += 1;
  return `egg-${n}`;
}

export function addObject(level: Level, tool: Tool, x: number, y: number): Ref | null {
  x = Math.round(x);
  y = Math.round(y);
  switch (tool.kind) {
    case 'select':
      return null;
    case 'platform':
      level.platforms.push({ type: 'platform', x, y, width: 200, height: 24 });
      return { kind: 'platform', index: level.platforms.length - 1 };
    case 'hazard': {
      const size = tool.type === 'spike' ? { width: 70, height: 24 } : { width: DEFAULT_HAZARD, height: DEFAULT_HAZARD };
      level.hazards.push({ type: tool.type, x, y, ...size });
      return { kind: 'hazard', index: level.hazards.length - 1 };
    }
    case 'powerup':
      level.powerups.push({ type: tool.type, x, y });
      return { kind: 'powerup', index: level.powerups.length - 1 };
    case 'egg': {
      const id = nextEggId(level);
      level.eggs.push({ id, label: id, x, y });
      return { kind: 'egg', index: level.eggs.length - 1 };
    }
    case 'spawn':
      level.spawn = { x, y };
      return { kind: 'spawn', index: 0 };
    case 'portal':
      level.portal = { x, y };
      return { kind: 'portal', index: 0 };
  }
}

export function removeObject(level: Level, ref: Ref): boolean {
  const list =
    ref.kind === 'platform' ? level.platforms
      : ref.kind === 'hazard' ? level.hazards
        : ref.kind === 'powerup' ? level.powerups
          : ref.kind === 'egg' ? level.eggs
            : null;
  if (!list || ref.index < 0 || ref.index >= list.length) return false;
  list.splice(ref.index, 1);
  return true;
}

export function duplicateObject(level: Level, ref: Ref, dx = 40, dy = 0): Ref | null {
  const shift = <T extends { x: number; y: number }>(item: T): T => ({ ...structuredClone(item), x: item.x + dx, y: item.y + dy });
  switch (ref.kind) {
    case 'platform': {
      const item = level.platforms[ref.index];
      if (!item) return null;
      level.platforms.push(shift(item));
      return { kind: 'platform', index: level.platforms.length - 1 };
    }
    case 'hazard': {
      const item = level.hazards[ref.index];
      if (!item) return null;
      level.hazards.push(shift(item));
      return { kind: 'hazard', index: level.hazards.length - 1 };
    }
    case 'powerup': {
      const item = level.powerups[ref.index];
      if (!item) return null;
      level.powerups.push(shift(item));
      return { kind: 'powerup', index: level.powerups.length - 1 };
    }
    case 'egg': {
      const item = level.eggs[ref.index];
      if (!item) return null;
      const id = nextEggId(level);
      level.eggs.push({ ...shift(item), id });
      return { kind: 'egg', index: level.eggs.length - 1 };
    }
    default:
      return null;
  }
}

/**
 * История правок: снимки уровня. push() — перед изменением; undo/redo
 * принимают текущее состояние, чтобы его можно было вернуть.
 */
export class History {
  private readonly past: string[] = [];
  private readonly future: string[] = [];

  constructor(private readonly limit = 200) {}

  push(level: Level): void {
    const snapshot = JSON.stringify(level);
    if (this.past[this.past.length - 1] === snapshot) return;
    this.past.push(snapshot);
    if (this.past.length > this.limit) this.past.shift();
    this.future.length = 0;
  }

  undo(current: Level): Level | null {
    const previous = this.past.pop();
    if (previous === undefined) return null;
    this.future.push(JSON.stringify(current));
    return JSON.parse(previous) as Level;
  }

  redo(current: Level): Level | null {
    const next = this.future.pop();
    if (next === undefined) return null;
    this.past.push(JSON.stringify(current));
    return JSON.parse(next) as Level;
  }

  /** Отбросить последний снимок (жест начался, но ничего не изменил). */
  drop(): void {
    this.past.pop();
  }

  get canUndo(): boolean {
    return this.past.length > 0;
  }

  get canRedo(): boolean {
    return this.future.length > 0;
  }

  clear(): void {
    this.past.length = 0;
    this.future.length = 0;
  }
}
