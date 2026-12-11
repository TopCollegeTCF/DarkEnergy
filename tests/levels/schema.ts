import { z } from 'zod';

export const PALETTES = ['dawn', 'noon', 'dusk', 'night'] as const;
export type LevelPalette = (typeof PALETTES)[number];

const Vec2Schema = z.object({ x: z.number(), y: z.number() });
const BaseObjectSchema = z.object({
  id: z.string().min(1),
  x: z.number(),
  y: z.number(),
});


export const FOREGROUND_ASSETS = [
  'fg-00', 'fg-01', 'fg-02', 'fg-03', 'fg-04', 'fg-05', 'fg-06',
  'fg-07', 'fg-08', 'fg-09', 'fg-10', 'fg-11', 'fg-12',
] as const;

export const ForegroundSpriteSchema = z.object({
  id: z.string().min(1),
  asset: z.enum(FOREGROUND_ASSETS),
  x: z.number().min(0),
  y: z.number(),
  scale: z.number().positive().max(1),
  depth: z.number(),
  flipX: z.boolean().default(false),
  alpha: z.number().min(0).max(1).default(1),
});

export const TerrainPolygonSchema = z.object({
  id: z.string().min(1),
  points: z.array(Vec2Schema).min(3),
});

export const LevelObjectSchema = z.discriminatedUnion('type', [
  BaseObjectSchema.extend({
    type: z.literal('hazard'),
    hazard: z.enum(['mine', 'saw', 'spike', 'turret', 'laser', 'rock', 'freeze', 'flame']),
    width: z.number().positive().optional(),
    height: z.number().positive().optional(),
  }),
  BaseObjectSchema.extend({
    type: z.literal('powerup'),
    powerup: z.enum(['size-up', 'size-down', 'speed-up', 'speed-down', 'duplicate', 'super-clone',
      'time-fast', 'time-slow', 'sticky', 'bouncy', 'roll-cw', 'roll-ccw']),
  }),
  BaseObjectSchema.extend({ type: z.literal('egg'), label: z.string().min(1) }),
  BaseObjectSchema.extend({
    type: z.literal('time-sphere'),
    effect: z.enum(['time-fast', 'time-slow']),
    radius: z.number().positive().default(18),
  }),
]);

export const LevelSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  order: z.number().int().positive(),
  palette: z.enum(PALETTES),
  length: z.number().positive(),
  height: z.number().positive(),
  scrollSpeed: z.number().positive(),
  spawn: Vec2Schema,
  portal: z.array(Vec2Schema).min(1),
  terrain: z.array(TerrainPolygonSchema).min(1),
  objects: z.array(LevelObjectSchema),
  foreground: z.array(ForegroundSpriteSchema).default([]),
  parallax: z.object({
    far: z.number().min(0).max(1),
    mid: z.number().min(0).max(1),
    near: z.number().min(0).max(1),
  }),
  version: z.string().min(1),
}).superRefine((level, ctx) => {
  const eggs = level.objects.filter((object) => object.type === 'egg');
  if (eggs.length !== 3) {
    ctx.addIssue({
      code: 'custom',
      path: ['objects'],
      message: `Ожидается ровно 3 яйца, найдено: ${eggs.length}`,
    });
  }

  const foregroundIds = new Set<string>();
  for (const [index, sprite] of level.foreground.entries()) {
    if (foregroundIds.has(sprite.id)) {
      ctx.addIssue({ code: 'custom', path: ['foreground', index, 'id'], message: `Повторяющийся id декорации: ${sprite.id}` });
    }
    foregroundIds.add(sprite.id);
    if (sprite.x > level.length) {
      ctx.addIssue({ code: 'custom', path: ['foreground', index, 'x'], message: 'Декорация находится за границами уровня' });
    }
  }

  const ids = new Set<string>();
  for (const [index, item] of level.objects.entries()) {
    if (ids.has(item.id)) {
      ctx.addIssue({ code: 'custom', path: ['objects', index, 'id'], message: `Повторяющийся id объекта: ${item.id}` });
    }
    ids.add(item.id);
    if (item.x < 0 || item.x > level.length || item.y < 0 || item.y > level.height) {
      ctx.addIssue({ code: 'custom', path: ['objects', index], message: 'Объект находится за границами уровня' });
    }
  }

  for (const [index, polygon] of level.terrain.entries()) {
    let twiceArea = 0;
    for (let pointIndex = 0; pointIndex < polygon.points.length; pointIndex++) {
      const current = polygon.points[pointIndex]!;
      const next = polygon.points[(pointIndex + 1) % polygon.points.length]!;
      twiceArea += current.x * next.y - next.x * current.y;
    }
    if (Math.abs(twiceArea) < 1) {
      ctx.addIssue({ code: 'custom', path: ['terrain', index, 'points'], message: 'Полигон рельефа должен иметь ненулевую площадь' });
    }
    for (const [pointIndex, point] of polygon.points.entries()) {
      if (point.x < 0 || point.x > level.length || point.y < 0 || point.y > level.height) {
        ctx.addIssue({ code: 'custom', path: ['terrain', index, 'points', pointIndex], message: 'Точка рельефа находится за границами уровня' });
      }
    }
  }

  if (level.spawn.x < 0 || level.spawn.x > level.length || level.spawn.y < 0 || level.spawn.y > level.height) {
    ctx.addIssue({ code: 'custom', path: ['spawn'], message: 'Точка появления находится за границами уровня' });
  }
  level.portal.forEach((point, index) => {
    if (point.x < 0 || point.x > level.length || point.y < 0 || point.y > level.height) {
      ctx.addIssue({ code: 'custom', path: ['portal', index], message: 'Портал находится за границами уровня' });
    }
  });
});

export type Level = z.infer<typeof LevelSchema>;
export type LevelObject = z.infer<typeof LevelObjectSchema>;
export type Vec2 = z.infer<typeof Vec2Schema>;
export type PowerUpType = Extract<LevelObject, { type: 'powerup' }>['powerup'] | Extract<LevelObject, { type: 'time-sphere' }>['effect'];
export type HazardType = Extract<LevelObject, { type: 'hazard' }>['hazard'];
