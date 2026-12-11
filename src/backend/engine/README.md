# BE — Движок

Эпик: [#4 Разработка движка](https://github.com/TopCollegeTCF/DarkEnergy/issues/4). Входит в B — Backend ([#2](https://github.com/TopCollegeTCF/DarkEnergy/issues/2)).

| Папка | Что внутри | Задачи |
|---|---|---|
| `core/` | Игровое время, шина событий, ввод, камера, коллизии, отладка (F1) | BE2 [#35](https://github.com/TopCollegeTCF/DarkEnergy/issues/35), BE3 [#36](https://github.com/TopCollegeTCF/DarkEnergy/issues/36) |
| `entities/` | `Clony`, `CloneGroup` — клон и стая | BE3 [#36](https://github.com/TopCollegeTCF/DarkEnergy/issues/36) |
| `state/` | `CloneState` — общие эффекты стаи | BE4 [#37](https://github.com/TopCollegeTCF/DarkEnergy/issues/37), BE5 [#38](https://github.com/TopCollegeTCF/DarkEnergy/issues/38) |
| `gameplay/` | Бонусы, ловушки, порталы, яйца | BE4 [#37](https://github.com/TopCollegeTCF/DarkEnergy/issues/37), BE5 [#38](https://github.com/TopCollegeTCF/DarkEnergy/issues/38) |
| `scenes/` | `GameScene` — сцена уровня, собирает всё вместе | BE4 [#37](https://github.com/TopCollegeTCF/DarkEnergy/issues/37) |

Каркас проекта и CI — BE1 [#33](https://github.com/TopCollegeTCF/DarkEnergy/issues/33), производительность и бета — BE6 [#39](https://github.com/TopCollegeTCF/DarkEnergy/issues/39). Тесты движка лежат в `tests/backend/engine/`.
