# Движок (A1)

PixiJS v8 (WebGL2) + Rapier2D WASM (детерминированная сборка) + собственный слой.
Phaser и Matter.js больше не используются.

## Стек

| Слой | Выбор | Где |
|---|---|---|
| Рендер | PixiJS v8, `preference: 'webgl'` (WebGL2), свой цикл без Pixi ticker | `render/Renderer.ts` |
| Физика | `@dimforge/rapier2d-deterministic-compat` — WASM внутри пакета (base64), одинаковый результат на всех устройствах | `physics/PhysicsWorld.ts` |
| Сборка | Vite + TypeScript strict (+ `noUncheckedIndexedAccess`, `noImplicitOverride`, `noUnused*`) | `vite.config.ts`, `tsconfig.json` |
| Цикл | фиксированный шаг 60 Гц + интерполяция рендера | `GameLoop.ts`, `PhysicsClock.ts` |
| Шейдеры | GLSL ES 3.0 через Pixi `Filter` | `render/filters/` |

## Кадр

```
requestAnimationFrame
  └─ PhysicsClock: N × (Input.beginStep → scenes.fixedUpdate(16.67 мс) → Input.endStep)   ≤ 5 шагов
  └─ scenes.update(delta, alpha)      интерполяция поз, анимация, CameraRig
  └─ camera.update(delta)             follow + dead zone + bounds + shake
  └─ renderer.render(t)               Layers.apply(camera) → фильтры → app.render()
  └─ onPostRender                     оверлеи на отдельных canvas (стекло садов)
```

`alpha` — остаток аккумулятора / шаг. Тела Rapier хранят `prevX/prevY` (до шага) и `x/y`
(после), рендер берёт `body.lerpX(alpha)`. Логика и физика не зависят от частоты экрана.

## Модули

- `Engine` — сборка: `Renderer`, `Input`, `GameEventBus`, `SceneManager`, `GameLoop`,
  `PerformanceMonitor`, `Rng`, реестр текстур и картинок. `Engine.create()` параллельно
  поднимает Pixi и грузит WASM Rapier.
- `scene/` — `Scene` (create / fixedUpdate / update / destroy) и `SceneContext`: всё, что
  сцена создаёт через `ctx.add(layer, obj)`, `ctx.onDispose()`, `ctx.scheduler`, освобождается
  при остановке и `restart()`. Несколько сцен работают одновременно (Game + HUD).
- `render/Renderer` — Pixi Application, логический вид 960×540: `letterbox` (классика) или
  `fill-height` (сады, ширина по экрану). `worldToClient()` — мир → CSS-пиксели canvas.
- `render/Layers` — стек слоёв: `sky, [параллакс…], terrain, items, actors, fx, foreground`
  под пост-обработкой и `hud, debug` поверх неё. Внутри слоя порядок — `zIndex`.
- `render/Camera` — чистая математика камеры (тестируется в node): follow с lerp,
  dead zone, `followOffset`, bounds с учётом zoom, shake, `worldToScreen/screenToWorld`.
  Семантика повторяет прежнюю камеру Phaser, чтобы не менять ощущение полёта.
  Примечание: `followOffset` вычитается из цели, поэтому при разгоне стая смещается
  вправо от центра (как было в Phaser). Для «взгляда вперёд» поменять знак в `CameraRig`.
- `render/ParallaxLayer` — слой с коэффициентом скорости; бесконечные полосы через
  `TilingSprite` (одна текстура на GPU), туман через `FogFilter`.
- `render/filters/` — `SilhouetteFilter` (заливка силуэтом + контровой свет по альфе),
  `FogFilter` (глубина + высота + анимированный fbm, привязанный к прокрутке слоя),
  `PostFxFilter` (грейдинг, виньетка, зерно, хроматическая аберрация). Базовый класс
  `EngineFilter` даёт типизированный доступ к униформам.
- `render/Quality` — профили `low / medium / high` (разрешение, AA, пост-обработка,
  октавы тумана). Автовыбор по устройству, `?quality=low|medium|high`, и `AdaptiveQuality`:
  при стабильно долгом кадре (> 22 мс 3 с) качество понижается на ходу.
- `physics/PhysicsWorld` — Rapier в пикселях (50 px = 1 м): статические коробки/круги,
  динамические шары, сенсоры, группы столкновений, очередь контактов, нормаль контакта.
  Создаётся на сцену и освобождает WASM-память в `destroy()`.
- `Collision` — группы: `CLONE 0x2` сталкивается с `TERRAIN 0x4` и `SENSOR 0x8`, клоны друг
  с другом — нет. Хелперы для контактов по меткам.
- `input/Input` — действия вместо клавиш (`input/actions.ts`). DOM-события копятся в
  очереди и применяются в начале шага → ввод детерминирован. `onPress()` — мгновенные
  UI-колбэки (F1, полноэкранный режим). Потеря фокуса отпускает всё.
- `FlapController` — тап: импульс, удержание: тяга, отпускание: падение; читает `Input`
  раз в шаг.
- `Replay` / `ReplayPlayer` — запись ввода по номерам шагов, воспроизведение даёт ту же
  траекторию (детерминированный Rapier + фиксированный шаг + seed).
- `Pool` — пул объектов с лимитом (клоны: 24), `prewarm()`.
- `Emitter` / `Events` — типизированная шина `GameEventBus`: `hud:update`, `group:changed`,
  `clone:died`, `powerup:collected`, `level:complete`, `level:reloaded`, `phase:changed`,
  `atmosphere:frame`.
- `Scheduler` — таймеры и tween'ы во времени сцены (замена delayedCall/tweens).
- `storage/SaveStore` — сохранения: конверт `{ v, savedAt, data }`, миграции по версиям,
  валидация zod, перенос со старых ключей, память вместо `localStorage`, если он недоступен.
- `PerformanceMonitor`, `DebugOverlay` (F1) — FPS, стоимость шагов Rapier и рендера, тела,
  коллайдеры, камера, качество. Текст обновляется 10 раз в секунду.

## Физика: перенос настроек с Matter

Константы в `src/app/config.ts` (`PHYSICS`) пересчитаны из прежних сил Matter.js
(сила за шаг 16.67 мс, масса шара r=14): гравитация 1000 px/с², взмах Δv = −325 px/с,
удержание 4870 px/с², дрейф 650 px/с² до 300 px/с, `frictionAir 0.02` → `linearDamping 1.22`.
Импульсы считаются от массы клона размера 1, поэтому крупный клон, как и раньше, тяжелее.
Трение пары — минимум, упругость — максимум (правила Matter).

## Уровни и редактор

- `src/game/levels/loader.ts` подключает все `src/game/levels/data/*.json` через `import.meta.glob`.
  `?level=<id>` открывает конкретный уровень.
- Горячая перезагрузка: плагин `tools/vite/levels.ts` при изменении JSON отправляет
  событие `darkenergy:level`, `GameScene` перезапускает уровень без перезагрузки страницы.
  Невалидный JSON отклоняется со списком ошибок в консоли.
- Редактор — отдельное приложение в `editor/` (`npm run editor`, порт 5174).

## Следующее по движку

1. Перенести фон садов (`src/game/animations/ForestAtmosphere`, Canvas 2D) в слои `ParallaxLayer`, а
   отражения стекла — в шейдер; тогда атмосферный режим тоже пойдёт целиком через WebGL.
2. Горячая клавиша для `ReplayPlayer`: перезапуск уровня с записанным вводом.
3. Звук на Web Audio поверх `GameEventBus` (A5).
4. Замер 24 клонов на среднем телефоне с `?quality=low` и профилем Rapier в debug-overlay.
