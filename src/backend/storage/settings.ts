import { z } from 'zod';
import {
  load,
  registerMigrations,
  save,
  STORAGE_KEYS,
  STORAGE_VERSION,
} from './storage';

export const SETTINGS_VERSION = STORAGE_VERSION;

export const LanguageSchema = z.enum(['ru', 'en']);
export const SettingsSchema = z.object({
  version: z.literal(SETTINGS_VERSION),
  musicVolume: z.number().finite().min(0).max(1),
  sfxVolume: z.number().finite().min(0).max(1),
  muted: z.boolean(),
  language: LanguageSchema,
  screenShake: z.boolean(),
});

export type Language = z.infer<typeof LanguageSchema>;
export type Settings = z.infer<typeof SettingsSchema>;
export type SettingsUpdate = Partial<Omit<Settings, 'version'>>;

function getBrowserLanguage(): Language {
  try {
    const language = typeof navigator === 'undefined' ? undefined : navigator.language;
    return language?.toLowerCase().startsWith('ru') ? 'ru' : 'en';
  } catch {
    return 'en';
  }
}

export function createDefaultSettings(language: Language = getBrowserLanguage()): Settings {
  return {
    version: SETTINGS_VERSION,
    musicVolume: 0.7,
    sfxVolume: 0.8,
    muted: false,
    language,
    screenShake: true,
  };
}

registerMigrations(STORAGE_KEYS.settings, {
  currentVersion: SETTINGS_VERSION,
  migrations: {},
});

export function loadSettings(): Settings {
  return load(STORAGE_KEYS.settings, SettingsSchema, createDefaultSettings());
}

/** Validate and synchronously persist the complete current settings record. */
export function saveSettings(settings: Settings): Settings {
  const parsed = SettingsSchema.safeParse(settings);
  if (!parsed.success) {
    try {
      console.warn('[settings] Не удалось сохранить: данные не проходят схему настроек.', parsed.error);
    } catch {
      // Logging must not interrupt the game.
    }
    return loadSettings();
  }

  save(STORAGE_KEYS.settings, parsed.data);
  return parsed.data;
}

/** Merge a setting change and persist it in the same call for immediate UI use. */
export function updateSettings(patch: SettingsUpdate): Settings {
  const current = loadSettings();
  const parsed = SettingsSchema.safeParse({ ...current, ...patch });
  if (!parsed.success) {
    try {
      console.warn('[settings] Изменение не сохранено: данные не проходят схему настроек.', parsed.error);
    } catch {
      // Logging must not interrupt the game.
    }
    return current;
  }

  save(STORAGE_KEYS.settings, parsed.data);
  return parsed.data;
}
