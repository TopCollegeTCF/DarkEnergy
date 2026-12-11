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

Код разделён по областям — у каждой своя папка, свой код задач и свои ответственные. Работайте в папке своей области; в каждой лежит README со списком задач.

```
src/
  main.ts                 точка входа
  app/                    общий каркас: конфиг Phaser, константы
  backend/                B  — Backend (#2)
    engine/               BE — движок (#4): core, entities, state, gameplay, GameScene
    storage/              BS — хранилище данных (#6): прогресс, настройки
  frontend/               F  — Frontend (#3)
    ui/                   FV — визуал и оформление, UX/UI (#7): экраны, HUD, меню
  game/                   G  — игровая составляющая (#17)
    levels/               GL — уровни (#18): схема, загрузчик, JSON-уровни
    audio/                GS — звук (#19): SoundManager, звуки, музыка
    animations/           GA — анимации и графика (#23): палитры, текстуры, VFX
  editor/                 редактор уровней (BS4, #16 — по желанию)
tests/                    тесты повторяют структуру src/: tests/backend/engine, tests/game/levels
public/assets/            статические ассеты (крупные — см. AssetsLink.md)
```

| Код | Область | Папка | Ответственные |
|---|---|---|---|
| BE | Движок | `src/backend/engine` | [Миша](https://github.com/stupiqplonde), [DozFire-College](https://github.com/DozFire-College) |
| BS | Хранилище | `src/backend/storage` | [Hitsuga-K](https://github.com/Hitsuga-K) |
| FV | Визуал и оформление (UX/UI) | `src/frontend/ui` | [Саша](https://github.com/Gor0o0) |
| GL | Уровни | `src/game/levels` | не назначен |
| GS | Звук | `src/game/audio` | не назначен |
| GA | Анимации и графика | `src/game/animations` | не назначен |

## Что уже работает

- Phaser 3 + Matter.js + TypeScript + Vite.
- Ядро движка (BE): фиксированный шаг физики 60 Гц, collision categories, типизированная шина событий, `LevelRuntime`, камера за центроидом с dead zone/look-ahead/zoom-out, пул клонов, state machine сцены, seed + запись ввода, замер физики, debug-overlay (F1).
- Силуэтные текстуры, параллакс-слои и палитры четырёх фаз.
- `FlapController`: тап — импульс, удержание — тяга, отпускание — гравитация.
- `CloneGroup` с общим `CloneState`; пауэр-ап `duplicate` создаёт нового клона.
- Сенсоры опасностей, портала, пауэр-апов и яиц; гибель и респавн стаи.
- HUD и валидация уровня через Zod + тест.

## Что дальше (по спринтам)

Бонусы и ловушки — BE4/BE5 (#37, #38); 15 уровней — GL (#18); меню и экраны — FV (#7); сохранения — BS (#6); звук — GS (#19); анимации и VFX — GA (#23); редактор — BS4 (#16); тестирование — #41.
