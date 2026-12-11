import { describe, it, expect } from 'vitest';
import { recordFlight, type FlightRecord } from '../../src/frontend/ui/flightLog';
import type { RunSummary } from '../../src/backend/engine/core/Events';

const run: RunSummary = {
  levelId: 'level-01', won: true, elapsedMs: 42_000, eggs: 2, eggsTotal: 4, collectedEggIds: ['egg-1', 'egg-3'], deaths: 0, survivors: 1,
};
const records = new Map<string, FlightRecord>([['level-01', { bestTimeMs: 40_000, bestEggs: 1 }]]);

describe('winning flight records', () => {
  it('creates both records on first victory', () => {
    expect(recordFlight(new Map(), run)).toEqual({
      record: { bestTimeMs: 42_000, bestEggs: 2 }, newTime: true, newEggs: true,
    });
  });
  it('tracks time and eggs independently', () => {
    expect(recordFlight(records, run)).toEqual({
      record: { bestTimeMs: 40_000, bestEggs: 2 }, newTime: false, newEggs: true,
    });
    expect(recordFlight(records, { ...run, elapsedMs: 30_000, eggs: 0 })).toEqual({
      record: { bestTimeMs: 30_000, bestEggs: 1 }, newTime: true, newEggs: false,
    });
  });
  it('does not count losses or ties as new records', () => {
    expect(recordFlight(records, { ...run, won: false }).record).toEqual(records.get(run.levelId));
    expect(recordFlight(new Map(), { ...run, won: false }).record).toBeUndefined();
    expect(recordFlight(records, { ...run, elapsedMs: 40_000, eggs: 1 })).toMatchObject({ newTime: false, newEggs: false });
  });
});
