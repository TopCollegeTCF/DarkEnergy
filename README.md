# BADLAND Web Clone — каркас проекта

Вертикальный срез: клон летает по принципу «тап/удержание», стая размножается, опасности убивают, портал завершает уровень, HUD показывает состояние.

Подробный план и распределение задач — в [BADLAND_PLAN.md](./BADLAND_PLAN.md).

![Игровой процесс: уровень Dawn, HUD и отладочная панель движка (F1)](./docs/gameplay.png)

## Запуск

```bash
npm install
npm run dev      # http://localhost:5173
npm test         # проверка схемы уровня
npm run build    # tsc + сборка в dist/
```

Управление: тап / пробел — взмах; удержание — непрерывный полёт вверх; отпускание — падение. Клон автоматически дрейфует вправо.

## Структура

```
src/core          ввод
src/entities      Clony, CloneGroup
src/state         CloneState (эффекты стаи)
src/gameplay      powerups, hazards, portals, objectives
src/levels        схема, загрузчик, данные уровней
src/art           палитры, генерация текстур
src/audio         SoundManager
src/meta          прогресс в localStorage
src/editor        редактор уровней (спринт 3–4)
src/scenes        Boot, Game, HUD
```

## Что уже работает

- Phaser 3 + Matter.js + TypeScript + Vite.
- Ядро A1: фиксированный шаг физики 60 Гц, collision categories, типизированная шина событий, `LevelRuntime`, камера за центроидом с dead zone/look-ahead/zoom-out, пул клонов, state machine сцены, seed + запись ввода, замер физики, debug-overlay (F1).
- Силуэтные текстуры, параллакс-слои и палитры четырёх фаз.
- `FlapController`: тап — импульс, удержание — тяга, отпускание — гравитация.
- `CloneGroup` с общим `CloneState`; пауэр-ап `duplicate` создаёт нового клона.
- Сенсоры опасностей, портала, пауэр-апов и яиц; гибель и респавн стаи.
- HUD и валидация уровня через Zod + тест.

## Что дальше (по спринтам)

A2 — остальные апы и опасности; A3 — 15 уровней; A4 — меню/сохранения; A5 — звук и VFX; A6 — редактор и QA-инфраструктура.
