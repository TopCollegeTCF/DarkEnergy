import './editor.css';
import { POWERUP_COLORS } from '../../src/backend/engine/gameplay/powerups';
import { HAZARD_TYPES, POWER_UP_TYPES, THEMES, type Level } from '../../src/game/levels/schema';
import { editorPreviewUrl, EditorLevelSchema, parseEditorJson, safeLevelId, serializeEditorLevel, validateEditorLevel } from '../../src/game/levels/editorPreview';
import { listProjectLevels, saveProjectLevel } from './api';
import { loadDrafts, makeDraft, MAX_DRAFTS, readPreference, saveDrafts } from './drafts';
import {
  addObject, cloneLevel, createEmptyLevel, duplicateObject, hitResizeHandle, hitTest, History,
  isHazardType, isPowerUpType, moveTo, removeObject, resizeFromCorner, resizeLevel, snap, type Ref, type Tool,
} from './model';
import { LevelView } from './view';

const GAME_URL_KEY = 'darkenergy-editor:game-url';
const GRID_KEY = 'darkenergy-editor:grid';

const $ = <T extends HTMLElement>(selector: string): T => {
  const element = document.querySelector<T>(selector);
  if (!element) throw new Error(`Missing element ${selector}`);
  return element;
};

const canvas = $<HTMLCanvasElement>('#view');
const view = new LevelView(canvas);
const history = new History();
const status = $<HTMLDivElement>('#status');
const levelSelect = $<HTMLSelectElement>('#level-select');
const draftSelect = $<HTMLSelectElement>('#draft-select');
const draftState = $<HTMLSpanElement>('#draft-state');
const renameDraftButton = $<HTMLButtonElement>('#draft-rename');
const deleteDraftButton = $<HTMLButtonElement>('#draft-delete');
const previewLink = $<HTMLAnchorElement>('#preview-link');
const fileInput = $<HTMLInputElement>('#file-input');
const saveButton = $<HTMLButtonElement>('#btn-save');
saveButton.hidden = !import.meta.env.DEV;
const drafts = loadDrafts();
let activeDraftKey = drafts.active;
let dirty = false;
let pending = false;
let storageOk = true;
let saveTimer: ReturnType<typeof setTimeout> | undefined;

let level: Level = createEmptyLevel();
let selected: Ref | null = null;
let tool: Tool = { kind: 'select' };
let grid = Number(readPreference(GRID_KEY) ?? 10) || 0;
let frame = 0;

type Drag =
  | { mode: 'move'; ref: Ref; dx: number; dy: number; changed: boolean }
  | { mode: 'resize'; ref: Ref; changed: boolean }
  | { mode: 'pan'; x: number; y: number; camX: number; camY: number };
let drag: Drag | null = null;
let spaceHeld = false;

// ---------- состояние ----------

function setStatus(text: string, kind: 'info' | 'ok' | 'error' = 'info'): void {
  status.textContent = text;
  status.dataset.kind = kind;
}

function validate(): boolean {
  const parsed = EditorLevelSchema.safeParse(level);
  if (parsed.success) {
    setStatus(`${level.id} · объектов: ${
      level.platforms.length + level.hazards.length + level.powerups.length + level.eggs.length}`, dirty ? 'info' : 'ok');
    return true;
  }
  const issue = parsed.error.issues[0];
  setStatus(`Ошибка схемы: ${issue?.path.join('.') ?? ''} — ${issue?.message ?? 'неизвестно'}`, 'error');
  return false;
}

function requestRender(): void {
  if (frame) return;
  frame = requestAnimationFrame(() => {
    frame = 0;
    view.draw(level, selected, grid);
  });
}

function showDraftState(text: string, warning = false): void {
  draftState.textContent = text;
  draftState.toggleAttribute('data-warning', warning);
}

function renderDraftList(): void {
  draftSelect.replaceChildren(new Option('— выбрать —', ''));
  for (const draft of drafts.items) draftSelect.append(new Option(`${draft.title} · ${draft.level.id}`, draft.key));
  draftSelect.value = activeDraftKey ?? '';
  renameDraftButton.disabled = deleteDraftButton.disabled = !activeDraftKey;
}

function persistDrafts(): boolean {
  drafts.active = activeDraftKey;
  try { storageOk = saveDrafts(drafts); }
  catch { storageOk = false; }
  showDraftState(storageOk ? (activeDraftKey ? 'Черновик сохранён' : '') :
    'Браузер не смог сохранить черновики. Экспортируйте JSON, чтобы не потерять работу.', !storageOk);
  return storageOk;
}

function flushDraft(): boolean {
  if (saveTimer !== undefined) clearTimeout(saveTimer);
  saveTimer = undefined;
  if (!pending) return storageOk;
  if (!validate()) {
    showDraftState('Сначала исправьте данные уровня. Изменения ещё не сохранены.', true);
    return false;
  }
  const existing = drafts.items.find(item => item.key === activeDraftKey);
  if (existing) existing.level = cloneLevel(level);
  else {
    if (drafts.items.length >= MAX_DRAFTS) {
      showDraftState('Лимит черновиков достигнут. Экспортируйте уровень и освободите место.', true);
      return false;
    }
    const draft = makeDraft(level);
    drafts.items.push(draft);
    activeDraftKey = draft.key;
  }
  pending = false;
  renderDraftList();
  return persistDrafts();
}

function maySwitch(): boolean {
  flushDraft();
  if (!pending) return true; // Valid drafts also stay in tab memory when local storage is full.
  return confirm('Последние изменения не удалось сохранить. Открыть другой уровень?');
}

function changed(): void {
  dirty = true;
  pending = true;
  previewLink.hidden = true;
  showDraftState('Сохранение черновика…');
  if (saveTimer !== undefined) clearTimeout(saveTimer);
  saveTimer = setTimeout(flushDraft, 320);
  validate();
  renderObjectProps();
  requestRender();
}

/** Записать снимок для undo и применить изменение. */
function commit(mutate: () => void): void {
  history.push(level);
  mutate();
  changed();
}

function setLevel(next: Level, options: { fit?: boolean; clean?: boolean } = {}): void {
  pending = false;
  previewLink.hidden = true;
  level = cloneLevel(next);
  selected = null;
  history.clear();
  dirty = !options.clean;
  renderLevelProps();
  renderObjectProps();
  if (options.fit) view.fit(level);
  validate();
  requestRender();
}

function select(ref: Ref | null): void {
  selected = ref;
  renderObjectProps();
  requestRender();
}

function setTool(next: Tool): void {
  tool = next;
  document.querySelectorAll<HTMLButtonElement>('#palette button').forEach((button) => {
    button.classList.toggle('active', button.dataset.tool === toolKey(next));
  });
}

const toolKey = (value: Tool): string => ('type' in value ? `${value.kind}:${value.type}` : value.kind);

// ---------- панели ----------

function button(label: string, onClick: () => void, key?: string, color?: number): HTMLButtonElement {
  const element = document.createElement('button');
  element.type = 'button';
  if (color !== undefined) {
    const swatch = document.createElement('span');
    swatch.className = 'swatch';
    swatch.style.background = `#${color.toString(16).padStart(6, '0')}`;
    element.append(swatch);
  }
  element.append(label);
  if (key) element.dataset.tool = key;
  element.addEventListener('click', onClick);
  return element;
}

function buildPalette(): void {
  const palette = $<HTMLElement>('#palette');
  const group = (title: string, tools: { label: string; tool: Tool; color?: number }[]): void => {
    const heading = document.createElement('h3');
    heading.textContent = title;
    const box = document.createElement('div');
    box.className = 'palette-group';
    for (const item of tools) box.append(button(item.label, () => setTool(item.tool), toolKey(item.tool), item.color));
    palette.append(heading, box);
  };
  group('Инструменты', [
    { label: 'Выбор', tool: { kind: 'select' } },
    { label: 'Платформа', tool: { kind: 'platform' } },
    { label: 'Яйцо', tool: { kind: 'egg' } },
    { label: 'Спавн', tool: { kind: 'spawn' } },
    { label: 'Портал', tool: { kind: 'portal' } },
  ]);
  group('Опасности', HAZARD_TYPES.map((type) => ({ label: type, tool: { kind: 'hazard', type } as Tool, color: 0x7a1f2b })));
  group('Пауэр-апы', POWER_UP_TYPES.map((type) => ({ label: type, tool: { kind: 'powerup', type } as Tool, color: POWERUP_COLORS[type] })));
  setTool(tool);
}

interface Field {
  label: string;
  value: string | number;
  type?: 'number' | 'text';
  options?: readonly string[];
  wide?: boolean;
  apply: (value: string) => void;
}

function renderFields(container: HTMLElement, fields: Field[]): void {
  container.replaceChildren();
  for (const field of fields) {
    const label = document.createElement('label');
    label.textContent = field.label;
    let input: HTMLInputElement | HTMLSelectElement;
    if (field.options) {
      input = document.createElement('select');
      for (const option of field.options) input.append(new Option(option, option));
      input.value = String(field.value);
    } else {
      input = document.createElement('input');
      input.type = field.type ?? 'number';
      input.value = String(field.value);
      if (input.type === 'number') input.step = 'any';
    }
    if (field.wide) input.classList.add('wide');
    input.id = `${container.id}-field-${container.childElementCount / 2}`;
    label.htmlFor = input.id;
    input.addEventListener('change', () => field.apply(input.value));
    container.append(label, input);
  }
}

const num = (value: string, fallback: number): number => {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
};
const clamp = (value: number, min: number, max: number): number => Math.min(max, Math.max(min, value));

function renderLevelProps(): void {
  renderFields($<HTMLElement>('#level-props'), [
    { label: 'id', value: level.id, type: 'text', apply: (v) => commit(() => { level.id = v.trim(); }) },
    { label: 'Название', value: level.name, type: 'text', apply: (v) => commit(() => { level.name = v; }) },
    { label: 'Тема', value: level.theme, options: THEMES, apply: (v) => commit(() => { level.theme = v as Level['theme']; }) },
    { label: 'Ширина', value: level.width, apply: (v) => {
      commit(() => resizeLevel(level, clamp(num(v, level.width), 1, 30_000), level.height));
      renderLevelProps();
    } },
    { label: 'Высота', value: level.height, apply: (v) => {
      commit(() => resizeLevel(level, level.width, clamp(num(v, level.height), 1, 4000)));
      renderLevelProps();
    } },
    { label: 'Темп полёта', value: level.scrollSpeed ?? 1, apply: (v) => {
      commit(() => { level.scrollSpeed = clamp(num(v, level.scrollSpeed ?? 1), 0.1, 2); });
      renderLevelProps();
    } },
    {
      label: 'Сетка', value: grid, apply: (v) => {
        grid = Math.max(0, num(v, grid));
        try { localStorage.setItem(GRID_KEY, String(grid)); } catch { /* Optional preference. */ }
        requestRender();
      },
    },
  ]);
}

function renderObjectProps(): void {
  const container = $<HTMLElement>('#object-props');
  const ref = selected;
  if (!ref) {
    container.innerHTML = '<p class="hint">Ничего не выбрано</p>';
    return;
  }
  const xy = (target: { x: number; y: number }): Field[] => [
    { label: 'x', value: target.x, apply: (v) => commit(() => { target.x = num(v, target.x); }) },
    { label: 'y', value: target.y, apply: (v) => commit(() => { target.y = num(v, target.y); }) },
  ];
  let fields: Field[] = [];
  switch (ref.kind) {
    case 'platform': {
      const p = level.platforms[ref.index];
      if (!p) break;
      fields = [...xy(p),
        { label: 'Ширина', value: p.width, apply: (v) => commit(() => { p.width = Math.max(1, num(v, p.width)); }) },
        { label: 'Высота', value: p.height, apply: (v) => commit(() => { p.height = Math.max(1, num(v, p.height)); }) }];
      break;
    }
    case 'hazard': {
      const h = level.hazards[ref.index];
      if (!h) break;
      fields = [
        { label: 'Тип', value: h.type, options: HAZARD_TYPES, apply: (v) => { if (isHazardType(v)) commit(() => { h.type = v; }); } },
        ...xy(h),
        { label: 'Ширина', value: h.width ?? 40, apply: (v) => commit(() => { h.width = Math.max(1, num(v, h.width ?? 40)); }) },
        { label: 'Высота', value: h.height ?? 40, apply: (v) => commit(() => { h.height = Math.max(1, num(v, h.height ?? 40)); }) },
      ];
      break;
    }
    case 'powerup': {
      const p = level.powerups[ref.index];
      if (!p) break;
      fields = [
        { label: 'Тип', value: p.type, options: POWER_UP_TYPES, apply: (v) => { if (isPowerUpType(v)) commit(() => { p.type = v; }); } },
        ...xy(p),
        { label: 'Радиус', value: p.radius ?? 12, apply: (v) => commit(() => { p.radius = clamp(num(v, p.radius ?? 12), 1, 64); }) },
      ];
      break;
    }
    case 'egg': {
      const e = level.eggs[ref.index];
      if (!e) break;
      fields = [
        { label: 'id', value: e.id, type: 'text', apply: (v) => commit(() => { e.id = v.trim(); }) },
        { label: 'Цель', value: e.label, type: 'text', apply: (v) => commit(() => { e.label = v; }) },
        ...xy(e),
      ];
      break;
    }
    case 'spawn':
      fields = xy(level.spawn);
      break;
    case 'portal':
      fields = xy(level.portal);
      break;
  }
  renderFields(container, fields);
}

async function refreshProjectList(selectId?: string, pickFirst = false): Promise<void> {
  try {
    const levels = await listProjectLevels();
    levelSelect.replaceChildren(new Option('— проект —', ''));
    for (const item of levels) {
      const option = new Option(item.level ? item.id : `${item.id} (ошибка схемы)`, item.id);
      option.disabled = !item.level;
      levelSelect.append(option);
    }
    levelSelect.value = selectId ?? '';
    levelSelect.onchange = () => {
      const item = levels.find((candidate) => candidate.id === levelSelect.value);
      if (!item?.level) return;
      if (!maySwitch()) {
        levelSelect.value = activeDraftKey ? '' : level.id;
        return;
      }
      activeDraftKey = null;
      setLevel(item.level, { fit: true, clean: true });
      renderDraftList();
      persistDrafts();
    };
    if (pickFirst && !activeDraftKey && !pending && !dirty) {
      const first = levels.find((item) => item.level);
      if (first?.level) {
        setLevel(first.level, { fit: true, clean: true });
        levelSelect.value = first.id;
      }
    }
  } catch (error) {
    setStatus(`Список уровней недоступен (редактор запущен не через npm run editor?): ${String(error)}`, 'error');
  }
}

// ---------- действия ----------

async function saveToProject(): Promise<boolean> {
  if (!validate()) return false;
  if (!import.meta.env.DEV) return flushDraft();
  try {
    await saveProjectLevel(validateEditorLevel(level));
    flushDraft();
    dirty = false;
    setStatus(`Сохранено в src/game/levels/data/${level.id}.json — запущенная игра перезагрузит уровень`, 'ok');
    await refreshProjectList(level.id);
    return true;
  } catch (error) {
    setStatus(`Не удалось сохранить: ${error instanceof Error ? error.message : String(error)}`, 'error');
    return false;
  }
}

function exportJson(): void {
  if (!validate()) return;
  let output: string;
  try { output = serializeEditorLevel(level, true); }
  catch (error) {
    setStatus(`Экспорт: ${error instanceof Error ? error.message : String(error)}`, 'error');
    return;
  }
  const blob = new Blob([output], { type: 'application/json' });
  const link = document.createElement('a');
  link.href = URL.createObjectURL(blob);
  link.download = `${level.id || 'level'}.json`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}

async function importJson(file: File): Promise<void> {
  try {
    if (file.size > 192_000) throw new Error('Файл уровня больше 192 КБ.');
    const imported = parseEditorJson(await file.text());
    if (!maySwitch()) return;
    activeDraftKey = null;
    levelSelect.value = '';
    setLevel(imported, { fit: true });
    changed();
  } catch (error) {
    setStatus(`Импорт: ${error instanceof Error ? error.message : String(error)}`, 'error');
  }
}

function testRun(): void {
  if (!validate()) return;
  try {
    const base = import.meta.env.DEV
      ? (readPreference(GAME_URL_KEY) ?? `${location.protocol}//${location.hostname}:5173/`)
      : new URL(location.protocol === 'file:' ? './DarkEnergy.html' : './design.html', location.href).href;
    const url = editorPreviewUrl(base, level);
    previewLink.href = url.href;
    const popup = window.open('about:blank', '_blank');
    if (popup) {
      popup.opener = null;
      popup.location.replace(url.href);
      previewLink.hidden = true;
    } else {
      previewLink.hidden = false;
      showDraftState('Браузер заблокировал вкладку. Откройте тест вручную.', true);
    }
  } catch (error) {
    setStatus(`Тестовый прогон: ${error instanceof Error ? error.message : String(error)}`, 'error');
  }
}

function undo(): void {
  const previous = history.undo(level);
  if (!previous) return;
  level = previous;
  selected = null;
  renderLevelProps();
  changed();
}

function redo(): void {
  const next = history.redo(level);
  if (!next) return;
  level = next;
  selected = null;
  renderLevelProps();
  changed();
}

// ---------- ввод на холсте ----------

canvas.addEventListener('pointerdown', (event) => {
  canvas.focus();
  canvas.setPointerCapture(event.pointerId);
  const world = view.toWorld(event.clientX, event.clientY);
  const tolerance = 8 / view.camera.zoom;

  if (event.button === 1 || spaceHeld || (event.button === 0 && tool.kind === 'select' && !hitTest(level, world.x, world.y, tolerance)
    && !(selected && hitResizeHandle(level, selected, world.x, world.y, tolerance)))) {
    if (event.button === 0 && !spaceHeld) select(null);
    drag = { mode: 'pan', x: event.clientX, y: event.clientY, camX: view.camera.x, camY: view.camera.y };
    return;
  }
  if (event.button !== 0) return;

  if (tool.kind !== 'select') {
    const current = tool;
    commit(() => { selected = addObject(level, current, snap(world.x, grid), snap(world.y, grid)); });
    if (!event.shiftKey) setTool({ kind: 'select' });
    return;
  }

  if (selected && hitResizeHandle(level, selected, world.x, world.y, tolerance)) {
    history.push(level);
    drag = { mode: 'resize', ref: selected, changed: false };
    return;
  }
  const hit = hitTest(level, world.x, world.y, tolerance);
  if (!hit) return;
  select(hit);
  history.push(level);
  const target = hit.kind === 'spawn' ? level.spawn : hit.kind === 'portal' ? level.portal
    : (hit.kind === 'platform' ? level.platforms : hit.kind === 'hazard' ? level.hazards
      : hit.kind === 'powerup' ? level.powerups : level.eggs)[hit.index];
  drag = { mode: 'move', ref: hit, dx: (target?.x ?? world.x) - world.x, dy: (target?.y ?? world.y) - world.y, changed: false };
});

canvas.addEventListener('pointermove', (event) => {
  if (!drag) return;
  if (drag.mode === 'pan') {
    view.camera.x = drag.camX - (event.clientX - drag.x) / view.camera.zoom;
    view.camera.y = drag.camY - (event.clientY - drag.y) / view.camera.zoom;
    requestRender();
    return;
  }
  const world = view.toWorld(event.clientX, event.clientY);
  if (drag.mode === 'move') moveTo(level, drag.ref, snap(world.x + drag.dx, grid), snap(world.y + drag.dy, grid));
  else resizeFromCorner(level, drag.ref, snap(world.x, grid), snap(world.y, grid));
  drag.changed = true;
  requestRender();
  renderObjectProps();
});

const endDrag = (): void => {
  if (drag && drag.mode !== 'pan') {
    if (drag.changed) changed();
    else history.drop(); // клик без перемещения не оставляет пустой шаг истории
  }
  drag = null;
};
canvas.addEventListener('pointerup', endDrag);
canvas.addEventListener('pointercancel', endDrag);

canvas.addEventListener('wheel', (event) => {
  event.preventDefault();
  view.zoomAt(event.clientX, event.clientY, Math.exp(-event.deltaY * 0.0015));
  requestRender();
}, { passive: false });

window.addEventListener('keydown', (event) => {
  const target = event.target as HTMLElement | null;
  const mod = event.ctrlKey || event.metaKey;
  if (mod && event.code === 'KeyS') {
    event.preventDefault();
    if (target && ['INPUT', 'SELECT', 'TEXTAREA'].includes(target.tagName)) target.blur();
    void saveToProject();
    return;
  }
  if (target && ['INPUT', 'SELECT', 'TEXTAREA'].includes(target.tagName)) return;
  if (event.code === 'Space') {
    spaceHeld = true;
    event.preventDefault();
  } else if (mod && event.code === 'KeyZ') {
    event.preventDefault();
    if (event.shiftKey) redo();
    else undo();
  } else if (mod && event.code === 'KeyY') {
    event.preventDefault();
    redo();
  } else if (mod && event.code === 'KeyD' && selected) {
    event.preventDefault();
    const ref = selected;
    commit(() => { selected = duplicateObject(level, ref, Math.max(grid, 10) * 4, 0) ?? ref; });
  } else if ((event.code === 'Delete' || event.code === 'Backspace') && selected) {
    const ref = selected;
    commit(() => {
      if (removeObject(level, ref)) selected = null;
    });
  } else if (event.code === 'Escape') {
    setTool({ kind: 'select' });
    select(null);
  } else if (selected && event.code.startsWith('Arrow')) {
    event.preventDefault();
    const step = (grid || 1) * (event.shiftKey ? 10 : 1);
    const ref = selected;
    const dx = event.code === 'ArrowLeft' ? -step : event.code === 'ArrowRight' ? step : 0;
    const dy = event.code === 'ArrowUp' ? -step : event.code === 'ArrowDown' ? step : 0;
    commit(() => {
      const box = ref.kind === 'spawn' ? level.spawn : ref.kind === 'portal' ? level.portal
        : (ref.kind === 'platform' ? level.platforms : ref.kind === 'hazard' ? level.hazards
          : ref.kind === 'powerup' ? level.powerups : level.eggs)[ref.index];
      if (box) moveTo(level, ref, box.x + dx, box.y + dy);
    });
  }
});
window.addEventListener('keyup', (event) => {
  if (event.code === 'Space') spaceHeld = false;
});

window.addEventListener('beforeunload', (event) => {
  if (!flushDraft()) {
    event.preventDefault();
    event.returnValue = true;
  }
});
window.addEventListener('pagehide', flushDraft);
document.addEventListener('visibilitychange', () => { if (document.hidden) flushDraft(); });

// ---------- кнопки ----------

$<HTMLButtonElement>('#btn-new').addEventListener('click', () => {
  const id = prompt('id нового уровня (латиница, цифры, дефис)', `level-${String(levelSelect.options.length).padStart(2, '0')}`);
  if (!id) return;
  if (!safeLevelId.test(id.trim())) {
    setStatus('id: нужны строчные латинские буквы, цифры или дефис; максимум 64 знака.', 'error');
    return;
  }
  if (!maySwitch()) return;
  activeDraftKey = null;
  levelSelect.value = '';
  setLevel(createEmptyLevel(id.trim()), { fit: true });
  changed();
});
$<HTMLButtonElement>('#btn-import').addEventListener('click', () => fileInput.click());
fileInput.addEventListener('change', () => {
  const file = fileInput.files?.[0];
  if (file) void importJson(file);
  fileInput.value = '';
});
$<HTMLButtonElement>('#btn-export').addEventListener('click', exportJson);
saveButton.addEventListener('click', () => void saveToProject());
$<HTMLButtonElement>('#btn-play').addEventListener('click', testRun);
$<HTMLButtonElement>('#btn-undo').addEventListener('click', undo);
$<HTMLButtonElement>('#btn-redo').addEventListener('click', redo);
$<HTMLButtonElement>('#btn-fit').addEventListener('click', () => {
  view.fit(level);
  requestRender();
});
for (const [id, factor] of [['#btn-zoom-in', 1.25], ['#btn-zoom-out', 0.8]] as const) {
  $<HTMLButtonElement>(id).addEventListener('click', () => {
    const box = canvas.getBoundingClientRect();
    view.zoomAt(box.x + box.width / 2, box.y + box.height / 2, factor);
    requestRender();
  });
}

draftSelect.addEventListener('change', () => {
  const requested = draftSelect.value;
  const next = drafts.items.find(item => item.key === requested);
  if (!next || !maySwitch()) {
    renderDraftList();
    return;
  }
  activeDraftKey = requested;
  levelSelect.value = '';
  setLevel(next.level, { fit: true });
  renderDraftList();
  persistDrafts();
});
renameDraftButton.addEventListener('click', () => {
  flushDraft();
  const draft = drafts.items.find(item => item.key === activeDraftKey);
  if (!draft) return;
  const next = prompt('Название черновика', draft.title)?.trim();
  if (!next) return;
  draft.title = next.slice(0, 100);
  renderDraftList();
  persistDrafts();
});
deleteDraftButton.addEventListener('click', () => {
  const index = drafts.items.findIndex(item => item.key === activeDraftKey);
  const draft = drafts.items[index];
  if (!draft || !confirm(`Удалить черновик «${draft.title}»? Файл проекта не изменится.`)) return;
  if (saveTimer !== undefined) clearTimeout(saveTimer);
  saveTimer = undefined;
  drafts.items.splice(index, 1);
  const next = drafts.items[Math.min(index, drafts.items.length - 1)];
  activeDraftKey = next?.key ?? null;
  levelSelect.value = '';
  setLevel(next?.level ?? createEmptyLevel(), { fit: true, clean: !next });
  renderDraftList();
  persistDrafts();
});

new ResizeObserver(() => {
  view.resize();
  requestRender();
}).observe(canvas);

// ---------- старт ----------

buildPalette();
view.resize();
const restored = drafts.items.find(item => item.key === activeDraftKey);
if (restored) {
  setLevel(restored.level, { fit: true });
  showDraftState('Черновик восстановлен');
} else {
  activeDraftKey = null;
  setLevel(level, { fit: true, clean: true });
}
renderDraftList();
void refreshProjectList(undefined, !restored);
