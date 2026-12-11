import type { GameEventBus, RunSummary } from '../../core/Events';
import { loadProgress, saveProgress } from '../../meta/progress';
import { loadSettings, saveSettings } from '../../backend/storage/settings';
import { getStorageStatus } from '../../backend/storage/storage';
import { LEVEL_IDS, loadLevel } from '../../levels/loader';
import { canFly, nextRoute, formatFlightTime } from './navigation';
import { firstFlightCue, type FirstFlightCue } from './firstFlight';
import { recordFlight, type FlightRecord } from './flightLog';
import { strings, type Language } from './strings';
import city0 from './art/city-0.webp';
import city1 from './art/city-1.webp';
import city2 from './art/city-2.webp';
import city3 from './art/city-3.webp';
import city4 from './art/city-4.webp';
import cityCloud from '../../art/eclipse-motion/cloud.webp?inline';
import playArt from './art/wis-play.png';
import settingsArt from './art/wis-settings.png';
import levelsArt from './art/wis-levels.png';
import './shell.css';

type Route = { screen: 'menu' | 'levels' | 'result' | 'settings' } | { screen: 'game'; id: string };
const city = [city0, city1, city2, city3, city4];

export function mountShell(bus: GameEventBus, play: (id: string) => void, stop: () => void): () => void {
  const app = document.querySelector<HTMLElement>('#shell')!;
  const stage = document.querySelector<HTMLElement>('#game')!;
  stage.tabIndex = -1;
  const unlocked = new Set<string>();
  const completed = new Set<string>();
  const records = new Map<string, FlightRecord>();
  function readProgress() {
    const progress = loadProgress();
    progress.unlocked.forEach(id => unlocked.add(id));
    (progress.completed ?? Object.keys(progress.eggs)).forEach(id => completed.add(id));
    for (const id of new Set([...Object.keys(progress.eggs), ...Object.keys(progress.bestTimes ?? {})])) {
      const current = records.get(id);
      const storedTime = progress.bestTimes?.[id];
      const bestTimeMs = current?.bestTimeMs === undefined ? storedTime :
        storedTime === undefined ? current.bestTimeMs : Math.min(current.bestTimeMs, storedTime);
      records.set(id, { bestEggs: Math.max(current?.bestEggs ?? 0, progress.eggs[id] ?? 0), bestTimeMs });
    }
  }
  readProgress();
  const availableToFly = (id: string) => canFly(LEVEL_IDS, completed, id, unlocked);
  let resultMarks = { newTime: false, newEggs: false };
  let route: Route = { screen: 'menu' };
  const saved = loadSettings();
  let language: Language = saved.language;
  let tips = saved.tips;
  let shownCue: FirstFlightCue | undefined;
  let passedIntro = false;
  let last: RunSummary | undefined;
  let paused = false;
  let activeLevelId: string | undefined;
  const scenery = el('div', '', 'de-scenery');
  scenery.setAttribute('aria-hidden', 'true');
  city.forEach((src, i) => {
    const layer = document.createElement('img');
    layer.src = src;
    layer.alt = '';
    layer.style.setProperty('--dx', [4, 8, 14, 22, 32][i] + 'px');
    layer.style.setProperty('--zoom', String([1.035, 1.055, 1.085, 1.125, 1.18][i]));
    scenery.append(layer);
    if (i === 0) {
      const cloud = document.createElement('img');
      cloud.src = cityCloud;
      cloud.alt = '';
      cloud.className = 'de-city-cloud';
      scenery.append(cloud);
    }
  });

  function el(tag: string, value: string, className = '') {
    const node = document.createElement(tag);
    node.textContent = value;
    node.className = className;
    return node;
  }
  function button(label: string, act: () => void, variant = '') {
    const node = document.createElement('button');
    node.type = 'button';
    node.className = 'de-button ' + variant;
    node.textContent = label;
    node.addEventListener('click', act);
    return node;
  }
  function crest(label: string, src: string, act: () => void, primary = false) {
    const node = button('', act, 'de-crest' + (primary ? ' de-crest-main' : ''));
    const img = document.createElement('img');
    img.src = src;
    img.alt = '';
    node.append(img, el('span', label, 'de-crest-label'));
    return node;
  }
  const levelName = (id: string) => id === 'level-01' ? strings[language].level : loadLevel(id).name;

  function goTo(next: Route) {
    if (next.screen === 'game' && !availableToFly(next.id)) return;
    if (route.screen === 'game') {
      stop();
    }
    route = next;
    paused = false;
    activeLevelId = next.screen === 'game' ? next.id : undefined;
    shownCue = undefined;
    passedIntro = false;
    render();
    if (next.screen === 'game') {
      stage.focus({ preventScroll: true });
      play(next.id);
    }
  }

  function render() {
    const t = strings[language];
    const s = route.screen;
    document.documentElement.lang = language;
    stage.toggleAttribute('inert', s !== 'game');
    app.dataset.screen = s;
    if (s === 'game') {
      app.replaceChildren();
      const pauseButton = button('Ⅱ', () => setPaused(true), 'de-pause-trigger');
      pauseButton.setAttribute('aria-label', 'Пауза');
      pauseButton.title = 'Пауза (Esc)';
      app.append(pauseButton);
      if (paused) renderPause();
      if (tips && route.screen === 'game' && route.id === 'level-01' && !paused) showHint(t.flap);
      return;
    }
    if (!app.contains(scenery)) app.replaceChildren(scenery);
    app.querySelector('.de-frame')?.remove();
    const frame = el('main', '', 'de-frame');
    const top = el('header', 'DARK ENERGY', 'de-brand');
    const panel = el('section', '', 'de-panel');
    if (s === 'menu') {
      const first = LEVEL_IDS.find(id => !completed.has(id) && availableToFly(id)) ?? LEVEL_IDS[0];
      panel.append(el('h1', t.title, 'de-title'));
      const actions = el('div', '', 'de-menu-stack');
      const start = crest(t.play, playArt, () => {
        if (first) goTo({ screen: 'game', id: first });
      }, true);
      start.disabled = !first;
      actions.append(
        start,
        crest(t.levels, levelsArt, () => goTo({ screen: 'levels' })),
        crest(t.settings, settingsArt, () => goTo({ screen: 'settings' })),
      );
      panel.append(actions);
    } else if (s === 'levels') {
      panel.append(el('h1', t.levelList));
      const progress = el('p', `${t.routesComplete}: ${LEVEL_IDS.filter(id => completed.has(id)).length} / ${LEVEL_IDS.length}`, 'de-route-count');
      const list = el('div', '', 'de-levels');
      LEVEL_IDS.forEach((id, i) => {
        const level = loadLevel(id);
        const record = records.get(id);
        const available = availableToFly(id);
        const row = button(String(i + 1).padStart(2, '0') + '  /  ' + levelName(id), () => goTo({ screen: 'game', id }), 'route');
        row.append(el('small', available ? (completed.has(id) ? '✓ ' + t.won : t.ready) : t.locked));
        if (record) {
          const time = record.bestTimeMs === undefined ? '' : `${t.bestTime}: ${formatFlightTime(record.bestTimeMs)}  ·  `;
          row.append(el('small', `${time}${t.eggs}: ${record.bestEggs}`));
        }
        row.dataset.level = level.id;
        row.disabled = !available;
        list.append(row);
      });
      panel.append(progress, list, button(t.back, () => goTo({ screen: 'menu' })));
    } else if (s === 'settings') {
      panel.append(el('h1', t.settings));
      const controls = el('div', '', 'de-settings');
      for (const [label, value, change] of [[t.language, language.toUpperCase(), () => { language = language === 'ru' ? 'en' : 'ru'; }],
        [t.tips, tips ? t.yes : t.no, () => { tips = !tips; }]] as const) {
        const row = el('div', '', 'de-setting');
        const b = button(value, () => { change(); saveSettings({ language, tips }); render(); app.querySelectorAll<HTMLButtonElement>('.de-setting button')[label === t.language ? 0 : 1]?.focus(); });
        b.setAttribute('aria-label', label + ': ' + value);
        row.append(el('span', label), b);
        controls.append(row);
      }
      panel.append(controls);
      if (getStorageStatus() === 'memory') panel.append(el('p', t.temporaryStorage, 'de-route-count'));
      panel.append(button(t.back, () => goTo({ screen: 'menu' })));
    } else if (last) {
      const result = last;
      const next = result.won ? nextRoute(LEVEL_IDS, result.levelId) : undefined;
      panel.append(el('p', levelName(result.levelId), 'de-eyebrow'), el('h1', result.won ? t.won : t.lost));
      const stats = el('div', '', 'de-stats');
      for (const [label, value] of [[t.survivors, String(result.survivors)], [t.eggs, result.eggs + ' / ' + result.eggsTotal], [t.time, formatFlightTime(result.elapsedMs)]] as const) {
        const box = el('div', '', 'de-stat');
        box.append(el('strong', value), el('small', label));
        stats.append(box);
      }
      if (result.won && (resultMarks.newTime || resultMarks.newEggs)) {
        const labels = [resultMarks.newTime ? t.bestTime : '', resultMarks.newEggs ? t.bestEggs : ''].filter(Boolean);
        panel.append(el('p', labels.join('  ·  '), 'de-record'));
      }
      const actions = el('div', '', 'de-actions');
      if (next !== undefined) actions.append(button(t.next, () => goTo({ screen: 'game', id: next }), 'primary'));
      actions.append(button(t.retry, () => goTo({ screen: 'game', id: result.levelId }), next ? '' : 'primary'),
        button(t.levels, () => goTo({ screen: 'levels' })), button(t.home, () => goTo({ screen: 'menu' })));
      panel.append(stats, actions);
    }
    frame.append(top, panel, el('footer', t.flight, 'de-foot'));
    app.append(frame);
    const heading = panel.querySelector('h1');
    heading?.setAttribute('tabindex', '-1');
    heading?.focus({ preventScroll: true });
  }
  function setPaused(value: boolean) {
    if (route.screen !== 'game' || paused === value) return;
    paused = value;
    bus.emit(value ? 'game:pause' : 'game:resume', {});
    if (value) app.querySelector('#flight-hint')?.remove();
    render();
    if (value) app.querySelector<HTMLButtonElement>('.de-pause-panel button')?.focus();
    else app.querySelector<HTMLButtonElement>('.de-pause-trigger')?.focus();
  }
  function renderPause() {
    const overlay = el('div', '', 'de-pause-overlay');
    overlay.setAttribute('role', 'dialog');
    overlay.setAttribute('aria-modal', 'true');
    overlay.setAttribute('aria-label', 'Игра на паузе');
    const panel = el('section', '', 'de-pause-panel');
    panel.append(el('p', 'DARK ENERGY', 'de-eyebrow'), el('h1', 'Пауза'));
    panel.append(
      button('Продолжить', () => setPaused(false), 'primary'),
      button('Начать заново', () => {
        const id = activeLevelId;
        if (!id) return;
        bus.emit('game:resume', {});
        stop();
        paused = false;
        route = { screen: 'game', id };
        play(id);
        render();
      }),
      button('В главное меню', () => {
        bus.emit('game:resume', {});
        paused = false;
        goTo({ screen: 'menu' });
      }),
    );
    overlay.append(panel);
    app.append(overlay);
  }
  function finish(data: RunSummary) {
    if (route.screen !== 'game' || route.id !== data.levelId) return;
    last = data;
    if (data.won) readProgress(); // Don't overwrite a better run saved by another tab.
    const updated = recordFlight(records, data);
    resultMarks = updated;
    if (data.won && updated.record) {
      records.set(data.levelId, updated.record);
      completed.add(data.levelId);
      unlocked.add(data.levelId);
      const next = nextRoute(LEVEL_IDS, data.levelId);
      if (next !== undefined) unlocked.add(next);
      saveProgress({
        unlocked: [...unlocked],
        completed: [...completed],
        eggs: Object.fromEntries([...records].map(([id, record]) => [id, record.bestEggs])),
        bestTimes: Object.fromEntries([...records].flatMap(([id, record]) =>
          record.bestTimeMs === undefined ? [] : [[id, record.bestTimeMs]])),
      });
    }
    queueMicrotask(() => { if (route.screen === 'game' && last === data) goTo({ screen: 'result' }); });
  }
  function showHint(label: string) {
    const hint = app.querySelector('#flight-hint') ?? el('div', '', 'de-hint');
    hint.id = 'flight-hint';
    hint.setAttribute('role', 'status');
    hint.textContent = label;
    if (!app.contains(hint)) app.append(hint);
  }
  function flight({ kind }: { kind: 'flap' | 'hold' }) {
    if (!tips || route.screen !== 'game' || route.id !== 'level-01' || passedIntro) return;
    if (kind === 'flap') showHint(strings[language].hold);
    else {
      passedIntro = true;
      app.querySelector('#flight-hint')?.remove();
    }
  }
  function position({ levelId, x }: { levelId: string; x: number }) {
    if (!tips || route.screen !== 'game' || route.id !== levelId || levelId !== 'level-01') return;
    if (!passedIntro && x >= 690) {
      passedIntro = true;
      app.querySelector('#flight-hint')?.remove();
    }
    const cue = firstFlightCue(x);
    if (cue === shownCue) return;
    shownCue = cue;
    if (cue) showHint(strings[language].firstFlight[cue]);
    else app.querySelector('#flight-hint')?.remove();
  }
  function shortcuts(event: KeyboardEvent) {
    if (event.key !== 'Escape' || event.repeat) return;
    if (route.screen === 'game') {
      event.preventDefault();
      setPaused(!paused);
    } else if (route.screen !== 'menu') {
      goTo({ screen: 'menu' });
    }
  }
  const offFinish = bus.on('run:finished', finish);
  const offFlight = bus.on('flight:input', flight);
  const offPosition = bus.on('flight:position', position);
  document.addEventListener('keydown', shortcuts);
  render();
  return () => {
    if (paused) bus.emit('game:resume', {});
    offFinish();
    offFlight();
    offPosition();
    document.removeEventListener('keydown', shortcuts);
    app.replaceChildren();
    delete app.dataset.screen;
  };
}
