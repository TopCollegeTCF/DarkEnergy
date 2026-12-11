import { describe, expect, it, vi } from 'vitest';
import type { Engine } from '../../../src/backend/engine/core/Engine';
import { GameEventBus } from '../../../src/backend/engine/core/Events';
import { SceneManager } from '../../../src/backend/engine/core/scene/SceneManager';

describe('scoped game event subscriptions', () => {
  it('does not retain old listeners after restarting or stopping a scene', () => {
    const events = new GameEventBus();
    const receive = vi.fn();
    const scenes = new SceneManager({ events } as Engine);
    scenes.register('listener', () => ({ create(ctx) { ctx.listen('egg:collected', receive); } }));
    scenes.start('listener');
    for (let i = 0; i < 20; i++) scenes.restart('listener');
    events.emit('egg:collected', { levelId: 'level-01', count: 1, total: 3 });
    expect(receive).toHaveBeenCalledTimes(1);
    scenes.stop('listener');
    events.emit('egg:collected', { levelId: 'level-01', count: 2, total: 3 });
    expect(receive).toHaveBeenCalledTimes(1);
  });
});
