import { describe, expect, it, vi } from 'vitest';
import { Emitter } from '../../../src/backend/engine/core/Emitter';

interface Events { ping: number; pong: { ok: boolean } }

describe('Emitter', () => {
  it('доставляет события подписчикам и отписывает по возвращённой функции', () => {
    const bus = new Emitter<Events>();
    const handler = vi.fn();
    const off = bus.on('ping', handler);
    bus.emit('ping', 1);
    off();
    bus.emit('ping', 2);
    expect(handler).toHaveBeenCalledTimes(1);
    expect(handler).toHaveBeenCalledWith(1);
  });

  it('once срабатывает один раз', () => {
    const bus = new Emitter<Events>();
    const handler = vi.fn();
    bus.once('pong', handler);
    bus.emit('pong', { ok: true });
    bus.emit('pong', { ok: false });
    expect(handler).toHaveBeenCalledTimes(1);
    expect(bus.listenerCount('pong')).toBe(0);
  });

  it('позволяет отписаться внутри обработчика', () => {
    const bus = new Emitter<Events>();
    const second = vi.fn();
    const off = bus.on('ping', () => off());
    bus.on('ping', second);
    bus.emit('ping', 1);
    bus.emit('ping', 2);
    expect(second).toHaveBeenCalledTimes(2);
  });
});
