# BS — Хранилище данных

Эпик: [#6 Разработка хранилища данных](https://github.com/TopCollegeTCF/DarkEnergy/issues/6). Ответственный: [Hitsuga-K](https://github.com/Hitsuga-K). Входит в B — Backend ([#2](https://github.com/TopCollegeTCF/DarkEnergy/issues/2)).

Вся работа с `localStorage` идёт только отсюда — сцены напрямую в `localStorage` не обращаются.

| Задача | Что сделать |
|---|---|
| BS1 [#13](https://github.com/TopCollegeTCF/DarkEnergy/issues/13) | Слой хранилища: обёртка над `localStorage` |
| BS2 [#14](https://github.com/TopCollegeTCF/DarkEnergy/issues/14) | Сохранение прогресса: уровни, яйца, рекорды (сейчас — `progress.ts`) |
| BS3 [#15](https://github.com/TopCollegeTCF/DarkEnergy/issues/15) | Сохранение настроек |
| BS4 [#16](https://github.com/TopCollegeTCF/DarkEnergy/issues/16) | Черновики редактора, импорт и экспорт (по желанию) |
