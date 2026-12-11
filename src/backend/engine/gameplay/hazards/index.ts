export const HAZARD_LABEL_PREFIX = 'hazard:';

export function isHazardLabel(label: string): boolean {
  return label.startsWith(HAZARD_LABEL_PREFIX);
}
