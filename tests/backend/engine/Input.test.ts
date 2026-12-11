import { describe, expect, it, vi } from 'vitest';
import { Input } from '../../../src/backend/engine/core/input/Input';

type Action = 'flap' | 'debug';
const bindings = { flap: { keys: ['Space'], pointer: true }, debug: { keys: ['F1'] } };

describe('Input', () => {
  it('применяет события только в начале шага', () => {
    const input = new Input<Action>(bindings);
    input.inject('flap', true, 'key:Space');
    expect(input.held('flap')).toBe(false);
    input.beginStep();
    expect(input.pressed('flap')).toBe(true);
    expect(input.held('flap')).toBe(true);
    input.endStep();
    expect(input.pressed('flap')).toBe(false);
    expect(input.held('flap')).toBe(true);
  });

  it('короткий тап внутри одного кадра даёт pressed и released в одном шаге', () => {
    const input = new Input<Action>(bindings);
    input.inject('flap', true, 'pointer:1');
    input.inject('flap', false, 'pointer:1');
    input.beginStep();
    expect(input.pressed('flap')).toBe(true);
    expect(input.released('flap')).toBe(true);
    expect(input.held('flap')).toBe(false);
  });

  it('держит действие, пока зажат хотя бы один источник', () => {
    const input = new Input<Action>(bindings);
    input.inject('flap', true, 'key:Space');
    input.inject('flap', true, 'pointer:1');
    input.inject('flap', false, 'key:Space');
    input.beginStep();
    expect(input.held('flap')).toBe(true);
    input.endStep();
    input.inject('flap', false, 'pointer:1');
    input.beginStep();
    expect(input.released('flap')).toBe(true);
  });

  it('releaseAll отпускает всё (потеря фокуса)', () => {
    const input = new Input<Action>(bindings);
    input.inject('flap', true, 'key:Space');
    input.beginStep();
    input.endStep();
    input.releaseAll();
    input.beginStep();
    expect(input.held('flap')).toBe(false);
    expect(input.released('flap')).toBe(true);
  });

  it('не оставляет тягу после потери фокуса до применения нажатия', () => {
    const input = new Input<Action>(bindings);
    input.inject('flap', true, 'key:Space');
    input.releaseAll();
    input.beginStep();
    expect(input.held('flap')).toBe(false);
    expect(input.pressed('flap')).toBe(false);
  });

  it('сброс полёта не выбрасывает событие включения отладки', () => {
    const input = new Input<Action>(bindings);
    input.inject('flap', true, 'key:Space');
    input.beginStep();
    input.endStep();
    input.inject('flap', true, 'pointer:1');
    input.inject('debug', true);
    input.releaseAction('flap');
    input.beginStep();
    expect(input.held('flap')).toBe(false);
    expect(input.released('flap')).toBe(true);
    expect(input.pressed('debug')).toBe(true);
  });

  it('onPress вызывается сразу, без ожидания шага', () => {
    const input = new Input<Action>(bindings);
    const callback = vi.fn();
    input.onPress('debug', callback);
    input.inject('debug', true);
    expect(callback).toHaveBeenCalledTimes(1);
  });

  it('не вызывает новую подписку при смене сцены из обработчика', () => {
    const input = new Input<Action>(bindings);
    const next = vi.fn();
    const first = vi.fn(() => {
      off();
      input.onPress('debug', next);
    });
    const off = input.onPress('debug', first);
    input.inject('debug', true);
    expect(first).toHaveBeenCalledTimes(1);
    expect(next).not.toHaveBeenCalled();
    input.inject('debug', true);
    expect(next).toHaveBeenCalledTimes(1);
  });

  it('выключенный ввод не принимает нажатия', () => {
    const input = new Input<Action>(bindings);
    input.setEnabled(false);
    input.inject('flap', true);
    input.beginStep();
    expect(input.held('flap')).toBe(false);
  });
});
