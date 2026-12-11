import { z } from 'zod';

export const THEMES = ['dawn', 'noon', 'dusk', 'night'] as const;
export type LevelTheme = (typeof THEMES)[number];

export const POWER_UP_TYPES = [
  'size-up',
  'size-down',
  'speed-up',
  'speed-down',
  'duplicate',
  'super-clone',
  'time-fast',
  'time-slow',
  'sticky',
  'bouncy',
  'roll-cw',
  'roll-ccw',
] as const;
export type PowerUpType = (typeof POWER_UP_TYPES)[number];

export const HAZARD_TYPES = [
  'mine',
  'saw',
  'spike',
  'turret',
  'laser',
  'rock',
  'freeze',
  'flame',
] as const;
export type HazardType = (typeof HAZARD_TYPES)[number];

const Vec2Schema = z.object({
  x: z.number(),
  y: z.number(),
});

export const PlatformSchema = z.object({
  type: z.literal('platform'),
  x: z.number(),
  y: z.number(),
  width: z.number().positive(),
  height: z.number().positive(),
});

export const HazardSchema = z.object({
  type: z.enum(HAZARD_TYPES),
  x: z.number(),
  y: z.number(),
  width: z.number().positive().optional(),
  height: z.number().positive().optional(),
});

export const PowerUpSchema = z.object({
  type: z.enum(POWER_UP_TYPES),
  x: z.number(),
  y: z.number(),
});

export const EggSchema = z.object({
  id: z.string(),
  label: z.string(),
  x: z.number(),
  y: z.number(),
});

export const LevelSchema = z.object({
  id: z.string(),
  name: z.string(),
  theme: z.enum(THEMES),
  width: z.number().positive(),
  height: z.number().positive(),
  spawn: Vec2Schema,
  portal: Vec2Schema.extend({
    width: z.number().positive().optional(),
    height: z.number().positive().optional(),
  }),
  platforms: z.array(PlatformSchema),
  hazards: z.array(HazardSchema),
  powerups: z.array(PowerUpSchema),
  eggs: z.array(EggSchema),
});

export type Level = z.infer<typeof LevelSchema>;
export type Vec2 = z.infer<typeof Vec2Schema>;
