import './editor.css';
import { POWERUP_COLORS } from '../../src/backend/engine/gameplay/powerups';
import { HAZARD_TYPES, LevelSchema, POWER_UP_TYPES, THEMES, type Level } from '../../src/game/levels/schema';
import { listProjectLevels, saveProjectLevel } from './api';
import {
  addObject, cloneLevel, createEmptyLevel, duplicateObject, hitResizeHandle, hitTest, History,
  isHazardType, isPowerUpType, moveTo, removeObject, resizeFromCorner, snap, type Ref, type Tool,
} from './model';
import { LevelView } from './view';

const DRAFT_KEY = 'darkenergy-editor:draft';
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
const fileInput = $<HTMLInputElement>('#file-input');

let level: Level = createEmptyLevel();
let selected: Ref | null = null;
let tool: Tool = { kind: 'select' };
let grid = Number(localStorage.getItem(GRID_KEY) ?? 10) || 0;
let dirty = false;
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
  const parsed = LevelSchema.safeParse(level);
  if (parsed.success) {
    setStatus(`${level.id} · ${dirty ? 'есть несохранённые изменения' : 'сохранено'} · объектов: ${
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

function changed(): void {
  dirty = true;
  try {
    localStorage.setItem(DRAFT_KEY, JSON.stringify(level));
  } catch {
    // Черновик — удобство; без storage редактор работает.
  }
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
    input.addEventListener('change', () => field.apply(input.value));
    container.append(label, input);
  }
}

const num = (value: string, fallback: number): number => {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
};

function renderLevelProps(): void {
  renderFields($<HTMLElement>('#level-props'), [
    { label: 'id', value: level.id, type: 'text', apply: (v) => commit(() => { level.id = v.trim(); }) },
    { label: 'Название', value: level.name, type: 'text', apply: (v) => commit(() => { level.name = v; }) },
    { label: 'Тема', value: level.theme, options: THEMES, apply: (v) => commit(() => { level.theme = v as Level['theme']; }) },
    { label: 'Ширина', value: level.width, apply: (v) => commit(() => { level.width = num(v, level.width); }) },
    { label: 'Высота', value: level.height, apply: (v) => commit(() => { level.height = num(v, level.height); }) },
    {
      label: 'Сетка', value: grid, apply: (v) => {
        grid = Math.max(0, num(v, grid));
        localStorage.setItem(GRID_KEY, String(grid));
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

async function refreshProjectList(selectId?: string): Promise<void> {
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
      if (dirty && !confirm('Есть несохранённые изменения. Открыть другой уровень?')) {
        levelSelect.value = level.id;
        return;
      }
      setLevel(item.level, { fit: true, clean: true });
    };
    if (!selectId && !localStorage.getItem(DRAFT_KEY)) {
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
  try {
    await saveProjectLevel(level);
    dirty = false;
    localStorage.removeItem(DRAFT_KEY);
    setStatus(`Сохранено в src/game/levels/data/${level.id}.json — запущенная игра перезагрузит уровень`, 'ok');
    await refreshProjectList(level.id);
    return true;
  } catch (error) {
    setStatus(`Не удалось сохранить: ${error instanceof Error ? error.message : String(error)}`, 'error');
    return false;
  }
}

function exportJson(): void {
  const blob = new Blob([`${JSON.stringify(level, null, 2)}\n`], { type: 'application/json' });
  const link = document.createElement('a');
  link.href = URL.createObjectURL(blob);
  link.download = `${level.id || 'level'}.json`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}

async function importJson(file: File): Promise<void> {
  try {
    const parsed = LevelSchema.safeParse(JSON.parse(await file.text()));
    if (!parsed.success) {
      setStatus(`Файл не прошёл схему: ${parsed.error.issues[0]?.message ?? ''}`, 'error');
      return;
    }
    setLevel(parsed.data, { fit: true });
    changed();
  } catch (error) {
    setStatus(`Не удалось прочитать JSON: ${String(error)}`, 'error');
  }
}

async function testRun(): Promise<void> {
  if (dirty && !(await saveToProject())) return;
  const base = localStorage.getItem(GAME_URL_KEY) ?? `${location.protocol}//${location.hostname}:5173/`;
  const url = new URL(base);
  url.searchParams.set('level', level.id);
  url.searchParams.set('mode', 'classic');
  window.open(url, 'darkenergy-game');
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
  if (target && ['INPUT', 'SELECT', 'TEXTAREA'].includes(target.tagName)) return;
  const mod = event.ctrlKey || event.metaKey;
  if (event.code === 'Space') {
    spaceHeld = true;
    event.preventDefault();
  } else if (mod && event.code === 'KeyS') {
    event.preventDefault();
    void saveToProject();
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
  if (dirty) event.preventDefault();
});

// ---------- кнопки ----------

$<HTMLButtonElement>('#btn-new').addEventListener('click', () => {
  const id = prompt('id нового уровня (латиница, цифры, дефис)', `level-${String(levelSelect.options.length).padStart(2, '0')}`);
  if (!id) return;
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
$<HTMLButtonElement>('#btn-save').addEventListener('click', () => void saveToProject());
$<HTMLButtonElement>('#btn-play').addEventListener('click', () => void testRun());
$<HTMLButtonElement>('#btn-undo').addEventListener('click', undo);
$<HTMLButtonElement>('#btn-redo').addEventListener('click', redo);
$<HTMLButtonElement>('#btn-fit').addEventListener('click', () => {
  view.fit(level);
  requestRender();
});

new ResizeObserver(() => {
  view.resize();
  requestRender();
}).observe(canvas);

// ---------- старт ----------

buildPalette();
view.resize();
function readDraft(): unknown {
  try {
    const text = localStorage.getItem(DRAFT_KEY);
    return text ? (JSON.parse(text) as unknown) : null;
  } catch {
    return null;
  }
}
const draft = readDraft();
const parsedDraft = draft ? LevelSchema.safeParse(draft) : null;
if (parsedDraft?.success) {
  setLevel(parsedDraft.data, { fit: true });
  setStatus(`Восстановлен черновик ${parsedDraft.data.id} — сохраните или откройте уровень из проекта`);
} else {
  setLevel(level, { fit: true });
}
void refreshProjectList(parsedDraft?.success ? parsedDraft.data.id : undefined);
