import { describe, expect, it, vi } from 'vitest';
import { Pool } from '../../../src/backend/engine/core/Pool';

interface Item { id: number; x: number; active: boolean }

function makePool(limit = Infinity) {
  let next = 0;
  const create = vi.fn((x: number): Item => ({ id: next++, x, active: true }));
  const pool = new Pool<Item, [number]>({
    create,
    reset: (item, x) => { item.x = x; item.active = true; },
    release: (item) => { item.active = false; },
  }, limit);
  return { pool, create };
}

describe('Pool', () => {
  it('переиспользует освобождённые объекты вместо создания новых', () => {
    const { pool, create } = makePool();
    const a = pool.acquire(1)!;
    pool.release(a);
    const b = pool.acquire(2)!;
    expect(b).toBe(a);
    expect(b.x).toBe(2);
    expect(b.active).toBe(true);
    expect(create).toHaveBeenCalledTimes(1);
  });

  it('соблюдает лимит активных объектов', () => {
    const { pool } = makePool(2);
    expect(pool.acquire(0)).not.toBeNull();
    expect(pool.acquire(0)).not.toBeNull();
    expect(pool.acquire(0)).toBeNull();
    expect(pool.activeCount).toBe(2);
  });

  it('prewarm создаёт объекты заранее и оставляет их свободными', () => {
    const { pool, create } = makePool(8);
    pool.prewarm(3, 0);
    expect(create).toHaveBeenCalledTimes(3);
    expect(pool.freeCount).toBe(3);
    expect(pool.activeCount).toBe(0);
  });

  it('не принимает чужой или уже освобождённый объект', () => {
    const { pool } = makePool();
    const a = pool.acquire(0)!;
    expect(pool.release(a)).toBe(true);
    expect(pool.release(a)).toBe(false);
    expect(pool.release({ id: 99, x: 0, active: true })).toBe(false);
  });
});
