export function nextRoute(ids: readonly string[], current: string): string | undefined {
  const pos = ids.indexOf(current);
  return pos < 0 ? undefined : ids[pos + 1];
}
export function canFly(ids: readonly string[], completed: ReadonlySet<string>, id: string, unlocked?: ReadonlySet<string>): boolean {
  const pos = ids.indexOf(id);
  if (pos >= 0 && unlocked?.has(id)) return true;
  const previous = ids[pos - 1];
  return pos === 0 || (pos > 0 && previous !== undefined && completed.has(previous));
}
export function formatFlightTime(ms: number): string {
  const seconds = Math.max(0, Math.floor(ms / 1000));
  return Math.floor(seconds / 60) + ':' + String(seconds % 60).padStart(2, '0');
}
