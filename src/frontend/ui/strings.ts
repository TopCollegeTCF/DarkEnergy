export type Language = 'ru' | 'en';
export const strings = {
  ru: {
    firstFlight: { climb: 'Удерживай, чтобы перелететь преграду', drop: 'Отпусти, чтобы проскользнуть под балкой', gate: 'Пройди между створками. Яйцо отмечает проход' },
    play: 'Играть', levels: 'Уровни', settings: 'Настройки', back: 'Назад',
    title: 'Планета железа', level: 'Первый полёт', levelList: 'Выбери маршрут',
    flight: 'Пробел или касание', language: 'Язык интерфейса', tips: 'Подсказки полёта',
    yes: 'Вкл.', no: 'Выкл.', flap: 'Нажми, чтобы взмахнуть', hold: 'Удерживай, чтобы набрать высоту',
    won: 'Маршрут пройден', lost: 'Стая потеряна', retry: 'Повторить',
    home: 'В главное меню', next: 'Следующий уровень', eggs: 'Яйца',
    survivors: 'Клонов дошло', time: 'Время', ready: 'Доступен',
    temporaryStorage: 'Браузер блокирует сохранение. Данные останутся только в этой вкладке.',
    routesComplete: 'Маршруты пройдены', bestTime: 'Лучшее время', bestEggs: 'Рекорд по яйцам',
    locked: 'Сначала пройди предыдущий маршрут',
  },
  en: {
    firstFlight: { climb: 'Hold to climb over the barrier', drop: 'Release to glide under the beam', gate: 'Fly between the gates. The egg marks the gap' },
    play: 'Play', levels: 'Levels', settings: 'Settings', back: 'Back',
    title: 'Planet of Iron', level: 'First Flight', levelList: 'Choose your route',
    flight: 'Space or tap', language: 'Interface language', tips: 'Flight hints',
    yes: 'On', no: 'Off', flap: 'Press to flap', hold: 'Hold to climb',
    won: 'Route complete', lost: 'Flock lost', retry: 'Try again',
    home: 'Main menu', next: 'Next level', eggs: 'Eggs',
    survivors: 'Clones through', time: 'Time', ready: 'Available',
    temporaryStorage: 'Browser storage is unavailable. Changes last only in this tab.',
    routesComplete: 'Routes cleared', bestTime: 'Best time', bestEggs: 'Egg record',
    locked: 'Complete the previous route first',
  },
} as const;
