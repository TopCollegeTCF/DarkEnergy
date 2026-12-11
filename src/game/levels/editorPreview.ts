import { LevelSchema, type Level } from './schema';

const MAX_FILE_BYTES = 192_000;
const MAX_HASH_LENGTH = 620_000;
const encoder = new TextEncoder();
export const safeLevelId = /^[a-z0-9][a-z0-9-]{0,63}$/;

export const EditorLevelSchema = LevelSchema.superRefine((level, ctx) => {
  const check = (ok: boolean, path: (string | number)[], message: string) => {
    if (!ok) ctx.addIssue({ code: 'custom', path, message });
  };
  check(safeLevelId.test(level.id), ['id'], 'Нужны строчные латинские буквы, цифры или дефис; максимум 64 знака.');
  check(level.name.trim().length > 0 && level.name.length <= 100, ['name'], 'Укажите название до 100 знаков.');
  check(level.width <= 30_000, ['width'], 'Максимальная ширина 30 000.');
  check(level.height <= 4000, ['height'], 'Максимальная высота 4 000.');
  const arrays = ['platforms', 'hazards', 'powerups', 'eggs', 'decorations'] as const;
  const total = arrays.reduce((sum, key) => sum + (level[key]?.length ?? 0), 0);
  check(total <= 1200, ['platforms'], 'На уровне должно быть не больше 1200 объектов.');
  let totalDeckWidth = 0;
  for (const [i, platform] of level.platforms.entries()) {
    totalDeckWidth += platform.width;
    check(platform.width <= 32_000 && platform.height <= 8000, ['platforms', i], 'Слишком большая платформа.');
  }
  check(totalDeckWidth <= 350_000, ['platforms'], 'Слишком большая суммарная длина платформ.');
  const checkPoint = (point: {x:number;y:number}, prefix: (string|number)[]) => {
    check(Math.abs(point.x) <= 64_000, [...prefix, 'x'], 'Координата X вне диапазона ±64 000.');
    check(Math.abs(point.y) <= 16_000, [...prefix, 'y'], 'Координата Y вне диапазона ±16 000.');
  };
  checkPoint(level.spawn, ['spawn']);
  checkPoint(level.portal, ['portal']);
  for (const key of ['spawn', 'portal'] as const) {
    const point = level[key];
    check(point.x >= 0 && point.x <= level.width, [key, 'x'], 'Точка должна быть внутри ширины уровня.');
    check(point.y >= 0 && point.y <= level.height, [key, 'y'], 'Точка должна быть внутри высоты уровня.');
  }
  for (const key of arrays) (level[key] ?? []).forEach((point, index) => checkPoint(point, [key, index]));
});

export function parseEditorJson(source: string): Level {
  if (encoder.encode(source).length > MAX_FILE_BYTES) throw new Error('Файл уровня больше 192 КБ.');
  let data: unknown;
  try { data = JSON.parse(source); }
  catch { throw new Error('Некорректный JSON. Проверьте кавычки, запятые и скобки.'); }
  return validateEditorLevel(data);
}

export function validateEditorLevel(raw: unknown): Level {
  const result = EditorLevelSchema.safeParse(raw);
  if (!result.success) {
    const issue = result.error.issues[0];
    throw new Error(`${issue?.path.join('.') || 'Уровень'}: ${issue?.message ?? 'ошибка схемы'}`);
  }
  return result.data;
}

export function serializeEditorLevel(level: Level, pretty = false): string {
  const parsed = validateEditorLevel(level);
  const compact = JSON.stringify(parsed);
  if (encoder.encode(compact).length >= MAX_FILE_BYTES) throw new Error('Файл уровня больше 192 КБ.');
  if (!pretty) return compact;
  const formatted = `${JSON.stringify(parsed, null, 2)}\n`;
  return encoder.encode(formatted).length <= MAX_FILE_BYTES ? formatted : `${compact}\n`;
}

/** Fragments aren't sent to the server. Preview data lives only in this browser tab. */
export function editorPreviewUrl(base: string, level: Level): URL {
  const url = new URL(base);
  const data = serializeEditorLevel(level);
  url.searchParams.delete('level');
  url.searchParams.set('editor-preview', '1');
  url.hash = new URLSearchParams({ draft: data }).toString();
  if (url.hash.length > MAX_HASH_LENGTH) throw new Error('Черновик слишком большой для тестового запуска.');
  return url;
}

export function editorPreviewLevel(hash: string): Level {
  if (hash.length > MAX_HASH_LENGTH) throw new Error('Черновик слишком большой для тестового запуска.');
  const json = new URLSearchParams(hash.replace(/^#/, '')).get('draft');
  if (!json) throw new Error('Черновик не передан. Запустите тест из редактора.');
  return parseEditorJson(json);
}
