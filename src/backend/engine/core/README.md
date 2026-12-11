# Ядро движка — BE2 [#35](https://github.com/TopCollegeTCF/DarkEnergy/issues/35), BE3 [#36](https://github.com/TopCollegeTCF/DarkEnergy/issues/36)

## Контракты

- `PhysicsClock` — фиксированный шаг 60 Гц, не более 5 шагов на кадр. Matter работает с `autoUpdate: false`; `GameScene` вызывает `world.step(FIXED_STEP_MS)` вручную.
- `FlapController` — ввод: тап/пробел создаёт импульс, удержание создаёт тягу, отпускание прекращает тягу. Есть `onFlap/onHoldStart/onHoldEnd`, `injectDown/injectUp` для replay и `setEnabled(false)`.
- `GameEventBus` — типизированная шина из `registry` (`events`). Ядро эмитит `hud:update`, `group:changed`, `clone:died`, `powerup:collected`, `level:complete`, `phase:changed`.
- `LevelRuntime` — построение и удаление всех тел/сенсоров уровня. `GameScene` только оркестрирует; сборка яиц и апов идёт через `tryCollectEgg/tryCollectPowerUp`.
- `PhaseMachine` — явные фазы `playing | dying | complete` вместо флагов. Переход эмитит `phase:changed`.
- `Clony`/`CloneGroup` — пул клонов, общий `CloneState`, центроид и разлёт стаи, лимит 24. Размножение использует `Rng` из registry.
- `CameraRig` — следует за центроидом через невидимый якорь, vertical dead zone, look-ahead по X, zoom-out при разлёте, shake.
- `Rng` + `ReplayRecorder`/`ReplayPlayer` — seed `0xC0FFEE`, запись ввода по времени сцены и синтетический ввод для воспроизведения.
- `PerformanceMonitor` — стоимость шага физики и длительность кадра; данные идут в debug-overlay.
- `DebugOverlay` (F1) — фаза, FPS/frame ms, шаги физики и их стоимость, число входных событий, клоны/пул, тела, камера, эффекты.

## Collision filters

- `CATEGORY_CLONE = 0x0002` — сталкивается с рельефом и сенсорами, но не с другими клонами.
- `CATEGORY_TERRAIN = 0x0004`.
- `CATEGORY_SENSOR = 0x0008` — опасности, апы, яйца, портал.

## Следующее по ядру

1. Включить `enableSleeping` и замерить 20+ клонов на мобильном; при необходимости — упростить collision-фильтры сенсоров.
2. Подключить `ReplayPlayer` к горячей клавише: перезапуск уровня с записанным вводом.
3. Экспорт реплея в консоль/файл по завершении уровня (уже есть `ReplayRecorder.export`).
4. Вынести параллакс из `GameScene` в `src/game/animations/Parallax.ts`, чтобы сцена была совсем тонкой.
