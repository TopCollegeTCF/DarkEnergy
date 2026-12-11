import { describe, expect, it } from 'vitest';
import {
  addObject, boxOf, createEmptyLevel, duplicateObject, hitResizeHandle, hitTest, History, moveTo,
  removeObject, resizeFromCorner, snap,
} from '../../editor/src/model';
import { LevelSchema } from '../../src/game/levels/schema';

describe('модель редактора', () => {
  it('новый уровень проходит схему игры', () => {
    expect(LevelSchema.safeParse(createEmptyLevel('level-02')).success).toBe(true);
  });

  it('добавляет объекты и находит верхний под курсором', () => {
    const level = createEmptyLevel();
    const ref = addObject(level, { kind: 'powerup', type: 'duplicate' }, 400, 300);
    expect(ref).toEqual({ kind: 'powerup', index: 0 });
    expect(hitTest(level, 405, 298)).toEqual(ref);
    // Пол уровня под пауэр-апом не перехватывает клик.
    expect(hitTest(level, 400, 520)?.kind).toBe('platform');
    expect(hitTest(level, 400, 100)).toBeNull();
  });

  it('тянет правый нижний угол, сохраняя левый верхний', () => {
    const level = createEmptyLevel();
    const ref = addObject(level, { kind: 'platform' }, 500, 300)!;
    const before = boxOf(level, ref)!;
    expect(hitResizeHandle(level, ref, before.x + before.width / 2, before.y + before.height / 2, 4)).toBe(true);
    resizeFromCorner(level, ref, before.x - before.width / 2 + 320, before.y - before.height / 2 + 40);
    const after = boxOf(level, ref)!;
    expect(after.width).toBe(320);
    expect(after.height).toBe(40);
    expect(after.x - after.width / 2).toBe(before.x - before.width / 2);
  });

  it('копия яйца получает уникальный id, спавн и портал не удаляются', () => {
    const level = createEmptyLevel();
    const egg = addObject(level, { kind: 'egg' }, 100, 100)!;
    duplicateObject(level, egg);
    expect(new Set(level.eggs.map((e) => e.id)).size).toBe(2);
    expect(removeObject(level, { kind: 'spawn', index: 0 })).toBe(false);
    expect(removeObject(level, egg)).toBe(true);
    expect(level.eggs).toHaveLength(1);
  });

  it('привязка к сетке и перемещение округляют координаты', () => {
    expect(snap(37, 10)).toBe(40);
    expect(snap(37, 0)).toBe(37);
    const level = createEmptyLevel();
    moveTo(level, { kind: 'portal', index: 0 }, 1000.4, 200.6);
    expect(level.portal).toEqual({ x: 1000, y: 201 });
  });

  it('undo/redo возвращают снимки уровня', () => {
    const history = new History();
    const level = createEmptyLevel();
    history.push(level);
    level.name = 'изменён';
    const undone = history.undo(level)!;
    expect(undone.name).toBe('Новый уровень');
    const redone = history.redo(undone)!;
    expect(redone.name).toBe('изменён');
    expect(history.canRedo).toBe(false);
  });
});
