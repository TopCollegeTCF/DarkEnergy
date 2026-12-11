import { describe, expect, it } from 'vitest';
import type { Engine } from '../../../src/backend/engine/core/Engine';
import type { Scene, SceneContext } from '../../../src/backend/engine/core/scene/Scene';
import { SceneManager } from '../../../src/backend/engine/core/scene/SceneManager';

function setup() {
  const log: string[] = [];
  const manager = new SceneManager({} as Engine);
  const make = (name: string, hooks: Partial<Scene> = {}): (() => Scene) => () => ({
    create(ctx: SceneContext) {
      log.push(`create:${name}`);
      ctx.onDispose(() => log.push(`dispose:${name}`));
      hooks.create?.(ctx);
    },
    fixedUpdate: () => log.push(`fixed:${name}`),
    update: hooks.update ?? (() => log.push(`update:${name}`)),
    destroy: () => log.push(`destroy:${name}`),
  });
  return { log, manager, make };
}

describe('SceneManager', () => {
  it('обновляет сцены в порядке запуска', () => {
    const { log, manager, make } = setup();
    manager.register('Hud', make('Hud')).register('Game', make('Game'));
    manager.start('Hud');
    manager.start('Game');
    log.length = 0;
    manager.fixedUpdate(16, 0);
    manager.update(16, 0);
    expect(log).toEqual(['fixed:Hud', 'fixed:Game', 'update:Hud', 'update:Game']);
  });

  it('restart внутри update выполняется после кадра и освобождает ресурсы сцены', () => {
    const { log, manager, make } = setup();
    let ctxRef: SceneContext | undefined;
    manager.register('Game', make('Game', {
      create: (ctx) => { ctxRef = ctx; },
      update: () => { log.push('update:Game'); ctxRef?.restart(); },
    }));
    manager.start('Game');
    log.length = 0;
    manager.update(16, 0);
    expect(log).toEqual(['update:Game', 'destroy:Game', 'dispose:Game', 'create:Game']);
    expect(manager.activeKeys).toEqual(['Game']);
  });

  it('сцена может запустить другую из create и остановить себя', () => {
    const { log, manager, make } = setup();
    manager
      .register('Boot', make('Boot', { create: (ctx) => { ctx.scenes.start('Game'); ctx.scenes.stop('Boot'); } }))
      .register('Game', make('Game'));
    manager.start('Boot');
    expect(manager.activeKeys).toEqual(['Game']);
    expect(log).toEqual(['create:Boot', 'create:Game', 'destroy:Boot', 'dispose:Boot']);
  });

  it('таймеры сцены очищаются при перезапуске', () => {
    const { manager, make } = setup();
    let fired = 0;
    let ctxRef: SceneContext | undefined;
    manager.register('Game', make('Game', {
      create: (ctx) => { ctxRef = ctx; ctx.scheduler.after(100, () => { fired += 1; }); },
    }));
    manager.start('Game');
    manager.update(50, 0);
    ctxRef?.restart();
    manager.update(60, 0);
    expect(fired).toBe(0);
    manager.update(60, 0);
    expect(fired).toBe(1);
    manager.update(500, 0);
    expect(fired).toBe(1);
  });
});
