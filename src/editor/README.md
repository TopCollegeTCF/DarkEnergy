# Редактор уровней (спринт 3–4, по желанию)

Сохранение черновиков, импорт и экспорт — BS4 [#16](https://github.com/TopCollegeTCF/DarkEnergy/issues/16).

Инструмент работает в браузере и использует тот же `LevelSchema`, что и игра.

План:
- сетка и палитра объектов (platform / hazard / powerup / egg / spawn / portal);
- drag&drop + панель свойств;
- экспорт/импорт JSON в формате `src/game/levels/data/*.json`;
- кнопка «тестовый прогон» → запуск `GameScene` с редактируемым уровнем;
- debug-overlay: hitbox, FPS, entity count.

Основные пользователи редактора — дизайнеры уровней.
