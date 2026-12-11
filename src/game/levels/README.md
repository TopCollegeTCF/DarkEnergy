# GL — Уровни

Эпик: [#18 Придумывание/проектирование/выстраивание игровых уровней](https://github.com/TopCollegeTCF/DarkEnergy/issues/18). Входит в G — Игровая составляющая ([#17](https://github.com/TopCollegeTCF/DarkEnergy/issues/17)).

| Файл / папка | Что внутри | Задача |
|---|---|---|
| `schema.ts` | Zod-схема уровня, из неё же берут тип игра и редактор | GL1 |
| `loader.ts` | Чтение и проверка JSON-уровней | GL1 |
| `data/*.json` | Сами уровни. Новый уровень — новый файл здесь | GL2 |

Тест схемы — `tests/game/levels/schema.test.ts`.
