import type { RunSummary } from '../../backend/engine/core/Events';

export interface FlightRecord {
  bestTimeMs?: number;
  bestEggs: number;
}

export function recordFlight(records: ReadonlyMap<string, FlightRecord>, run: RunSummary) {
  const prior = records.get(run.levelId);
  if (!run.won) return { record: prior, newTime: false, newEggs: false };
  const newTime = prior?.bestTimeMs === undefined || run.elapsedMs < prior.bestTimeMs;
  const newEggs = !prior || run.eggs > prior.bestEggs;
  return {
    record: {
      bestTimeMs: newTime ? run.elapsedMs : prior!.bestTimeMs,
      bestEggs: newEggs ? run.eggs : prior!.bestEggs,
    },
    newTime,
    newEggs,
  };
}
