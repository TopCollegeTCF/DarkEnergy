import { describe, expect, it, vi } from 'vitest';
import type Phaser from 'phaser';
import { FlapController } from '../../../src/backend/engine/core/FlapController';

vi.mock('phaser', () => ({
  default: {
    Input: { Events: { POINTER_DOWN: 'pointerdown', POINTER_UP: 'pointerup', POINTER_UP_OUTSIDE: 'pointerupoutside' } },
    Core: { Events: { BLUR: 'blur', HIDDEN: 'hidden' } },
    Scenes: { Events: { SHUTDOWN: 'shutdown' } },
  },
}));

type Listener = (...args: unknown[]) => void;

class EventEmitter {
  private readonly listeners = new Map<string, Set<Listener>>();

  on(name: string, handler: Listener): void {
    if (!this.listeners.has(name)) this.listeners.set(name, new Set());
    this.listeners.get(name)!.add(handler);
  }

  once(name: string, handler: Listener): void {
    const wrapped: Listener = (...args) => {
      this.off(name, wrapped);
      handler(...args);
    };
    this.on(name, wrapped);
  }

  off(name: string, handler: Listener): void {
    const handlers = this.listeners.get(name);
    handlers?.delete(handler);
    if (handlers?.size === 0) this.listeners.delete(name);
  }

  emit(name: string, ...args: unknown[]): void {
    for (const listener of this.listeners.get(name) ?? []) listener(...args);
  }

  eventNames(): string[] {
    return [...this.listeners.keys()];
  }
}

function setup() {
  const input = Object.assign(new EventEmitter(), { keyboard: new EventEmitter() });
  const visibility = new EventEmitter();
  const events = new EventEmitter();
  const time = { now: 100 };
  const flap = new FlapController({ input, game: { events: visibility }, events, time } as unknown as Phaser.Scene);
  flap.onFlap = vi.fn();
  flap.onHoldStart = vi.fn();
  flap.onHoldEnd = vi.fn();
  const spaceDown = (repeat = false) => input.keyboard.emit('keydown-SPACE', { repeat });
  const spaceUp = () => input.keyboard.emit('keyup-SPACE');
  const pointerDown = (id: number) => input.emit('pointerdown', { id });
  const pointerUp = (id: number) => input.emit('pointerup', { id });
  return { flap, input, visibility, events, time, spaceDown, spaceUp, pointerDown, pointerUp };
}

describe('FlapController', () => {
  it('keeps Space held after a pointer release, without a second flap or hold timer reset', () => {
    const { flap, time, spaceDown, spaceUp, pointerDown, pointerUp } = setup();
    spaceDown();
    time.now += 35;
    pointerDown(0);
    time.now += 15;
    pointerUp(0);
    expect(flap.isHolding).toBe(true);
    expect(flap.holdDurationMs).toBe(50);
    expect(flap.onFlap).toHaveBeenCalledTimes(1);
    expect(flap.onHoldStart).toHaveBeenCalledTimes(1);
    expect(flap.onHoldEnd).not.toHaveBeenCalled();
    spaceUp();
    expect(flap.isHolding).toBe(false);
    expect(flap.holdDurationMs).toBe(0);
    expect(flap.onHoldEnd).toHaveBeenCalledTimes(1);
  });

  it('keeps a touch held after Space goes up and stops when the touch ends outside', () => {
    const { flap, input, spaceDown, spaceUp, pointerDown } = setup();
    pointerDown(1);
    spaceDown();
    spaceUp();
    expect(flap.isHolding).toBe(true);
    input.emit('pointerupoutside', { id: 1 });
    expect(flap.isHolding).toBe(false);
    expect(flap.onFlap).toHaveBeenCalledTimes(1);
    expect(flap.onHoldEnd).toHaveBeenCalledTimes(1);
  });

  it('keeps separate pointers and makes synthetic replay input a separate source', () => {
    const { flap, pointerDown, pointerUp } = setup();
    pointerDown(1);
    pointerDown(2);
    flap.injectDown();
    pointerUp(1);
    flap.injectUp();
    expect(flap.isHolding).toBe(true);
    pointerUp(2);
    expect(flap.isHolding).toBe(false);
    expect(flap.onFlap).toHaveBeenCalledTimes(1);
    expect(flap.onHoldEnd).toHaveBeenCalledTimes(1);
    flap.injectDown();
    flap.injectUp();
    expect(flap.onFlap).toHaveBeenCalledTimes(2);
    expect(flap.onHoldEnd).toHaveBeenCalledTimes(2);
  });

  it('clears lost focus once and ignores repeated keydown after returning', () => {
    const { flap, visibility, spaceDown, pointerDown } = setup();
    spaceDown();
    pointerDown(0);
    visibility.emit('blur');
    visibility.emit('hidden');
    spaceDown(true);
    expect(flap.isHolding).toBe(false);
    expect(flap.onHoldEnd).toHaveBeenCalledTimes(1);
    expect(flap.onFlap).toHaveBeenCalledTimes(1);
    spaceDown();
    expect(flap.isHolding).toBe(true);
    expect(flap.onFlap).toHaveBeenCalledTimes(2);
  });

  it('releases inputs when disabled and detaches them when the scene shuts down', () => {
    const { flap, input, visibility, events, spaceDown, pointerDown } = setup();
    spaceDown();
    pointerDown(0);
    flap.setEnabled(false);
    flap.injectDown();
    pointerDown(1);
    expect(flap.isHolding).toBe(false);
    expect(flap.onHoldEnd).toHaveBeenCalledTimes(1);
    flap.setEnabled(true);
    expect(flap.isHolding).toBe(false);
    spaceDown();
    events.emit('shutdown');
    expect(flap.isHolding).toBe(false);
    expect(visibility.eventNames()).toEqual([]);
    expect(input.eventNames()).toEqual([]);
    expect(input.keyboard.eventNames()).toEqual([]);
    expect(events.eventNames()).toEqual([]);
  });
});
