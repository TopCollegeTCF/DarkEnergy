# FV — Визуал и оформление (UX/UI)

Эпик: [#7 Разработка главного визуала/оформления приложения](https://github.com/TopCollegeTCF/DarkEnergy/issues/7). Входит в F — Frontend ([#3](https://github.com/TopCollegeTCF/DarkEnergy/issues/3)).

Новые экраны кладём в `scenes/`, общие UI-компоненты (кнопка, панель, иконка яйца) — в `components/`, тексты интерфейса RU/EN — в один файл строк.

| Задача | Что сделать |
|---|---|
| FV1 [#8](https://github.com/TopCollegeTCF/DarkEnergy/issues/8) | Каркас интерфейса и переходы между экранами |
| FV2 [#9](https://github.com/TopCollegeTCF/DarkEnergy/issues/9) | Главное меню и выбор уровня |
| FV3 [#10](https://github.com/TopCollegeTCF/DarkEnergy/issues/10) | HUD и пауза (сейчас — `scenes/HUDScene.ts`) |
| FV4 [#11](https://github.com/TopCollegeTCF/DarkEnergy/issues/11) | Экран результатов и подсказки |
| FV5 [#12](https://github.com/TopCollegeTCF/DarkEnergy/issues/12) | Экран настроек |

`scenes/BootScene.ts` — стартовая загрузка перед первым экраном.

## Интерфейс Dark Energy (#8)

`Shell.ts` рисует HTML-экраны поверх Phaser и переключает сцены без перезагрузки.
Результаты поступают через `run:finished`. HUD не изменён. Настройки и
открытые маршруты живут в памяти вкладки до подключения командного хранения.
Список уровней показывает число пройденных маршрутов, лучшее время и
максимум собранных яиц. Это независимые рекорды, только по успешным
полётам; результат не записывается при проигрыше.

Пять планов фона собраны из Eclipse-City-Assets-v3. Рамки титульного меню
`wis-*.png` взяты из архива Wis без изменений; текст кладётся поверх
отдельным слоем и меняется вместе с языком интерфейса.
