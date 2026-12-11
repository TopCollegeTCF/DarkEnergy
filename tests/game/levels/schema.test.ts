import { describe, expect, it } from 'vitest';
import level01 from '../../../src/game/levels/data/level-01.json';
import { LevelSchema } from '../../../src/game/levels/schema';

describe('схема уровня', () => {
  it('принимает демо-уровень', () => {
    expect(() => LevelSchema.parse(level01)).not.toThrow();
  });

  it('отвергает уровень без точки спавна', () => {
    expect(() => LevelSchema.parse({ ...level01, spawn: undefined })).toThrow();
  });

  it('отвергает неизвестную тему', () => {
    expect(() => LevelSchema.parse({ ...level01, theme: 'sunset' })).toThrow();
  });
});
