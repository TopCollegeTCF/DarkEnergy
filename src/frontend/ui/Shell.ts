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
  let shake = saved.shake ?? true;
  let paused = false;
  let scoreFrame = 0;
  let newlyUnlocked: string | undefined;
  let shownCue: FirstFlightCue | undefined;
  let passedIntro = false;
  let last: RunSummary | undefined;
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
      if (paused) setPaused(false);
      stop();
    }
    route = next;
    shownCue = undefined;
    passedIntro = false;
    render();
    if (next.screen === 'game') {
      stage.focus({ preventScroll: true });
      play(next.id);
    }
  }

  function render() {
    cancelAnimationFrame(scoreFrame);
    const t = strings[language];
    const s = route.screen;
    document.documentElement.lang = language;
    stage.toggleAttribute('inert', s !== 'game');
    app.dataset.screen = s;
    if (s === 'game') {
      app.replaceChildren();
      const tools = el('div', '', 'de-game-tools');
      const eggs = el('span', t.eggs + ': 0', 'de-egg-count');
      eggs.id = 'flight-eggs';
      tools.append(eggs, button(t.pause, () => setPaused(true)));
      app.append(tools);
      if (tips && route.screen === 'game' && route.id === 'level-01') showHint(t.flap);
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
        if (id === newlyUnlocked) {
          row.classList.add('de-unlocked');
          const opening = el('span', '🔓', 'de-open-lock');
          opening.setAttribute('aria-hidden', 'true');
          row.append(opening);
        }
        row.disabled = !available;
        list.append(row);
      });
      panel.append(progress, list, button(t.back, () => goTo({ screen: 'menu' })));
      newlyUnlocked = undefined;
    } else if (s === 'settings') {
      panel.append(el('h1', t.settings));
      const controls = el('div', '', 'de-settings');
      for (const [label, value, change] of [[t.language, language.toUpperCase(), () => { language = language === 'ru' ? 'en' : 'ru'; }],
        [t.tips, tips ? t.yes : t.no, () => { tips = !tips; }],
        [t.shake, shake ? t.yes : t.no, () => { shake = !shake; bus.emit('settings:shake', { enabled: shake }); }]] as const) {
        const row = el('div', '', 'de-setting');
        const index = controls.childElementCount;
        const b = button(value, () => { change(); saveSettings({ language, tips, shake }); render(); app.querySelectorAll<HTMLButtonElement>('.de-setting button')[index]?.focus(); });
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
      const eggs = el('div', '', 'de-result-eggs');
      eggs.setAttribute('aria-hidden', 'true');
      for (let i = 0; i < Math.min(result.eggs, 30); i++) {
        const egg = el('i', '', 'de-result-egg');
        egg.style.animationDelay = Math.min(i * 68, 500) + 'ms';
        eggs.append(egg);
      }
      const counters: HTMLElement[] = [];
      for (const [label, value] of [[t.survivors, String(result.survivors)], [t.eggs, result.eggs + ' / ' + result.eggsTotal], [t.time, formatFlightTime(result.elapsedMs)]] as const) {
        const box = el('div', '', 'de-stat');
        const count = el('strong', value);
        counters.push(count);
        box.append(count, el('small', label));
        stats.append(box);
      }
      if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
        const started = performance.now();
        const paint = (now: number) => {
          const progress = Math.min(1, (now - started) / 620);
          counters[0]!.textContent = String(Math.round(result.survivors * progress));
          counters[1]!.textContent = Math.floor(result.eggs * progress) + ' / ' + result.eggsTotal;
          counters[2]!.textContent = formatFlightTime(Math.round(result.elapsedMs * progress));
          if (progress < 1) scoreFrame = requestAnimationFrame(paint);
        };
        scoreFrame = requestAnimationFrame(paint);
        frame.addEventListener('pointerdown', () => {
          cancelAnimationFrame(scoreFrame);
          paint(started + 620);
          eggs.getAnimations({ subtree: true }).forEach((animation) => animation.finish());
        }, { once: true });
      }
      if (result.won && (resultMarks.newTime || resultMarks.newEggs)) {
        const labels = [resultMarks.newTime ? t.bestTime : '', resultMarks.newEggs ? t.bestEggs : ''].filter(Boolean);
        panel.append(el('p', labels.join('  ·  '), 'de-record'));
      }
      const actions = el('div', '', 'de-actions');
      if (next !== undefined) actions.append(button(t.next, () => goTo({ screen: 'game', id: next }), 'primary'));
      actions.append(button(t.retry, () => goTo({ screen: 'game', id: result.levelId }), next ? '' : 'primary'),
        button(t.levels, () => goTo({ screen: 'levels' })), button(t.home, () => goTo({ screen: 'menu' })));
      panel.append(stats, eggs, actions);
    }
    frame.append(top, panel, el('footer', t.flight, 'de-foot'));
    app.append(frame);
    const heading = panel.querySelector('h1');
    heading?.setAttribute('tabindex', '-1');
    heading?.focus({ preventScroll: true });
  }
  function finish(data: RunSummary) {
    if (route.screen !== 'game' || route.id !== data.levelId) return;
    last = data;
    if (data.won) readProgress(); // Don't overwrite a better run saved by another tab.
    const updated = recordFlight(records, data);
    resultMarks = updated;
    if (data.won && updated.record) {
      const next = nextRoute(LEVEL_IDS, data.levelId);
      if (next !== undefined && !availableToFly(next)) newlyUnlocked = next;
      records.set(data.levelId, updated.record);
      completed.add(data.levelId);
      unlocked.add(data.levelId);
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
  function setPaused(value: boolean) {
    if (route.screen !== 'game' || paused === value) return;
    paused = value;
    bus.emit('game:pause', { paused });
    stage.toggleAttribute('inert', paused);
    app.querySelector('.de-pause')?.remove();
    if (!paused) { stage.focus({ preventScroll: true }); return; }
    const t = strings[language];
    const overlay = el('div', '', 'de-pause');
    const panel = el('section', '', 'de-panel');
    panel.setAttribute('role', 'dialog');
    panel.setAttribute('aria-label', t.pause);
    const resume = button(t.resume, () => setPaused(false), 'primary');
    panel.append(el('h1', t.pause), resume, button(t.home, () => {
      setPaused(false);
      goTo({ screen: 'menu' });
    }));
    overlay.append(panel);
    app.append(overlay);
    resume.focus();
  }
  function shortcuts(event: KeyboardEvent) {
    if (event.key !== 'Escape' || event.repeat) return;
    if (route.screen === 'game') setPaused(!paused);
    else if (route.screen !== 'menu') goTo({ screen: 'menu' });
  }
  const offFinish = bus.on('run:finished', finish);
  const offFlight = bus.on('flight:input', flight);
  const offPosition = bus.on('flight:position', position);
  const offPhase = bus.on('phase:changed', ({ phase }) => {
    if (phase !== 'complete') return;
    const control = app.querySelector('.de-game-tools button');
    if (!control) return;
    control.textContent = strings[language].skip;
    control.replaceWith(button(strings[language].skip, () => bus.emit('game:skip-finale', undefined)));
  });
  const offEgg = bus.on('egg:collected', ({ x, y, count }) => {
    const counter = app.querySelector<HTMLElement>('#flight-eggs');
    if (!counter) return;
    counter.textContent = strings[language].eggs + ': ' + count;
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const world = stage.getBoundingClientRect();
    const target = counter.getBoundingClientRect();
    const egg = el('i', '', 'de-egg-flight');
    egg.setAttribute('aria-hidden', 'true');
    app.append(egg);
    const flight = egg.animate([
      { transform: `translate(${world.left + x}px, ${world.top + y}px) scale(1)`, opacity: 1 },
      { transform: `translate(${target.left + target.width / 2}px, ${target.top + target.height / 2}px) scale(.4)`, opacity: 0.3 },
    ], { duration: 460, easing: 'cubic-bezier(.36,.1,.25,1)' });
    flight.onfinish = () => egg.remove();
    flight.oncancel = () => egg.remove();
  });
  document.addEventListener('keydown', shortcuts);
  render();
  return () => {
    offFinish();
    offFlight();
    offPosition();
    offPhase();
    offEgg();
    cancelAnimationFrame(scoreFrame);
    document.removeEventListener('keydown', shortcuts);
    app.replaceChildren();
    delete app.dataset.screen;
  };
}
