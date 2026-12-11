export const HAZARD_LABEL_PREFIX = 'hazard:';

export function isHazardLabel(label: string): boolean {
  return label.startsWith(HAZARD_LABEL_PREFIX);
}

export function isLethalHazard(label: string, effects: { sticky: boolean; bouncy: boolean }): boolean {
  if (!isHazardLabel(label)) return false;
  return label !== HAZARD_LABEL_PREFIX + 'saw' || !(effects.sticky || effects.bouncy);
}
