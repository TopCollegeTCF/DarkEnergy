import { z } from 'zod';
import { load, save, STORAGE_KEYS, STORAGE_VERSION } from './storage';

export const FlightHintSchema = z.enum(['flap', 'hold', 'climb', 'drop', 'gate', 'bonus']);
export type FlightHint = z.infer<typeof FlightHintSchema>;

const TutorialSchema = z.object({
  version: z.literal(STORAGE_VERSION),
  seen: z.array(FlightHintSchema),
});

export function loadSeenFlightHints(): Set<FlightHint> {
  const { seen } = load(STORAGE_KEYS.tutorial, TutorialSchema, { version: STORAGE_VERSION, seen: [] });
  return new Set(seen);
}

export function rememberFlightHint(hint: FlightHint): boolean {
  // Read before writing so two open tabs don't overwrite each other's hints.
  const seen = loadSeenFlightHints();
  if (seen.has(hint)) return false;
  seen.add(hint);
  save(STORAGE_KEYS.tutorial, { version: STORAGE_VERSION, seen: [...seen] });
  return true;
}
