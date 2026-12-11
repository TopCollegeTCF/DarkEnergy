import { z } from 'zod';
import { load, save, STORAGE_KEYS, STORAGE_VERSION } from './storage';

const SettingsSchema = z.object({
  version: z.literal(STORAGE_VERSION),
  language: z.enum(['ru', 'en']),
  tips: z.boolean(),
  shake: z.boolean().optional(),
});
export type Settings = Omit<z.infer<typeof SettingsSchema>, 'version'>;

export function loadSettings(): Settings {
  const { language, tips, shake } = load(STORAGE_KEYS.settings, SettingsSchema, {
    version: STORAGE_VERSION, language: 'ru' as const, tips: true,
  });
  return shake === undefined ? { language, tips } : { language, tips, shake };
}

export function saveSettings(settings: Settings): void {
  save(STORAGE_KEYS.settings, { ...settings, version: STORAGE_VERSION });
}
