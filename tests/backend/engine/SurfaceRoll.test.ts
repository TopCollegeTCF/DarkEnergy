import { beforeAll, describe, expect, it } from 'vitest';
import { initPhysics, PhysicsWorld } from '../../../src/backend/engine/core/physics/PhysicsWorld';
import { rollSpeed } from '../../../src/backend/engine/core/SurfaceRoll';
import {
  CATEGORY_CLONE, CLONE_FILTER, SENSOR_GROUPS, TERRAIN_GROUPS,
} from '../../../src/backend/engine/core/Collision';

beforeAll(initPhysics);

describe('Rapier terrain contact and rolling', () => {
  it('turns the sprite on a floor without slowing the ball', () => {
    const world = new PhysicsWorld({ gravityY: 1000 });
    try {
      world.addStaticBox(400, 40, 800, 22, { label: 'platform', friction: 0.6, ...TERRAIN_GROUPS });
      const ball = world.addDynamicBall(50, 15, 14, {
        label: 'clony', lockRotation: true, membership: CATEGORY_CLONE, filter: CLONE_FILTER,
        friction: 0, frictionCombine: 'min',
      });
      ball.setVelocity(300, 0);
      let spin = 0;
      for (let i = 0; i < 30; i++) {
        world.step(1 / 60);
        spin = rollSpeed(spin, { x: ball.vx / 60, y: ball.vy / 60 }, 14, world.supportingNormal(ball.collider));
      }
      expect(world.supportingNormal(ball.collider)?.y).toBeCloseTo(-1);
      expect(spin).toBeCloseTo(5 / 14);
      expect(ball.vx).toBeCloseTo(300);
      expect(ball.raw.rotation()).toBe(0);
    } finally {
      world.destroy();
    }
  });

  it('ignores a wall and overlapping sensor, and decays in the air', () => {
    const world = new PhysicsWorld({ gravityY: 0 });
    try {
      world.addStaticBox(50, 40, 20, 120, { label: 'platform', ...TERRAIN_GROUPS });
      world.addStaticCircle(25, 30, 18, { label: 'portal', sensor: true, ...SENSOR_GROUPS });
      const ball = world.addDynamicBall(27, 30, 14, {
        label: 'clony', membership: CATEGORY_CLONE, filter: CLONE_FILTER,
      });
      world.step(1 / 60);
      expect(world.supportingNormal(ball.collider)).toBeUndefined();
      expect(rollSpeed(0.3, { x: 5, y: 0 }, 14)).toBeCloseTo(0.291);
      expect(rollSpeed(0, { x: -5, y: 0 }, 14, { x: 0, y: -1 })).toBeLessThan(0);
    } finally {
      world.destroy();
    }
  });

  it('starts clockwise and counterclockwise visual spin without terrain contact', () => {
    const still = { x: 0, y: 0 };
    const cw = rollSpeed(0, still, 14, undefined, 1);
    const ccw = rollSpeed(0, still, 14, undefined, -1);
    expect(cw).toBeGreaterThan(0);
    expect(ccw).toBeCloseTo(-cw);
    expect(rollSpeed(0, still, 14)).toBe(0);
  });

  it('eases a reversal against natural floor rolling without changing the speed target', () => {
    const velocity = { x: 5, y: 0 };
    const normal = { x: 0, y: -1 };
    const natural = 5 / 14;
    const first = rollSpeed(natural, velocity, 14, normal, -1);
    const second = rollSpeed(first, velocity, 14, normal, -1);
    expect(first).toBeLessThan(natural);
    expect(first).toBeGreaterThan(second);
    expect(second).toBeLessThan(0);
    let spin = second;
    for (let i = 0; i < 20; i++) spin = rollSpeed(spin, velocity, 14, normal, -1);
    expect(spin).toBeCloseTo(-Math.PI / 20, 7);
    expect(rollSpeed(natural, velocity, 14, normal, 0)).toBeCloseTo(natural, 7);
  });

  it('can resize without dropping collision groups or trigger events', () => {
    const world = new PhysicsWorld({ gravityY: 0 });
    try {
      world.addStaticCircle(52, 50, 12, { label: 'egg', sensor: true, ...SENSOR_GROUPS });
      const ball = world.addDynamicBall(15, 50, 14, {
        label: 'clony', membership: CATEGORY_CLONE, filter: CLONE_FILTER, events: true,
      });
      const groups = ball.collider.raw.collisionGroups();
      ball.collider.setRadius(25.2);
      expect(ball.collider.raw.collisionGroups()).toBe(groups);
      ball.setVelocity(60, 0);
      const events = world.step(1 / 60);
      expect(events.some((e) => e.started && [e.a.label, e.b.label].includes('egg'))).toBe(true);
    } finally {
      world.destroy();
    }
  });
});
