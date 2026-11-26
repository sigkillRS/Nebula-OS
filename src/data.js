// Демонстрационная библиотека: узнаваемые игры с обложками, нарисованными кодом.
// Помечаются как демо — до прикрепления своего .exe запуск недоступен.
const DEMO_LIBRARY = [
  {
    id: 'cyberpunk-2077',
    title: 'Cyberpunk 2077',
    genre: { ru: 'Ролевая игра · Открытый мир', en: 'RPG · Open world' },
    desc: {
      ru: 'Ночной город, начинённый технологиями и контрактами. Найдите свой путь среди корпораций, банд и легенд.',
      en: 'A city of steel, technology and contracts. Find your path through corporations, gangs and legends.',
    },
    pattern: 'cyber',
    label: '2077',
  },
  {
    id: 'elden-ring',
    title: 'Elden Ring',
    genre: { ru: 'Экшен · RPG', en: 'Action · RPG' },
    desc: {
      ru: 'Золотое кольцо рассыпалось. Отправляйтесь в Земли Между, чтобы собрать его осколки и стать новым властелином.',
      en: 'The Golden Ring has shattered. Journey into the Lands Between to gather its shards and become a new lord.',
    },
    pattern: 'ring',
    label: 'ELDEN',
  },
  {
    id: 'spider-man-2',
    title: 'Spider-Man 2',
    genre: { ru: 'Экшен · Приключение', en: 'Action · Adventure' },
    desc: {
      ru: 'Два Человека-паука, один город и симбиот, который меняет всё. Держите Нью-Йорк на весу.',
      en: 'Two Spider-Men, one city, and a symbiote that changes everything. Keep New York hanging in the balance.',
    },
    pattern: 'web',
    label: 'SPIDER',
  },
  {
    id: 'god-of-war-ragnarok',
    title: 'God of War Ragnarok',
    genre: { ru: 'Экшен · Приключение', en: 'Action · Adventure' },
    desc: {
      ru: 'Кратос и Атрей отправляются в путешествие по девяти мирам навстречу Рагнарёку и выбору, который изменит всё.',
      en: 'Kratos and Atreus journey across the Nine Worlds toward Ragnarok and the last chances it brings.',
    },
    pattern: 'ragnarok',
    label: 'RAGNAROK',
  },
  {
    id: 'horizon-forbidden-west',
    title: 'Horizon Forbidden West',
    genre: { ru: 'Экшен · Приключение', en: 'Action · Adventure' },
    desc: {
      ru: 'Элой отправляется на Запретный запад, где старые машины стали опаснее, а прошлое земли хранит ответы о её происхождении.',
      en: 'Aloy journeys into the Forbidden West, where old machines are more dangerous and the land remembers the secrets of her origin.',
    },
    pattern: 'horizon',
    label: 'HORIZON',
  },
];

// Демо-каталог магазина. Обложки монохромные, рисуются кодом.
const STORE_GAMES = [
  {
    id: 'orbital-dawn',
    pattern: 'orbit',
    title: { ru: 'Орбитальный рассвет', en: 'Orbital Dawn' },
    genre: { ru: 'Космос · Приключение', en: 'Space · Adventure' },
    desc: {
      ru: 'Проснитесь на станции, которую все забыли. Восстановите системы, найдите команду и встретьте рассвет над родной планетой.',
      en: 'Wake up on a station everyone forgot. Restore the systems, find your crew and watch the sunrise over your home planet.',
    },
  },
  {
    id: 'neon-codex',
    pattern: 'grid',
    title: { ru: 'Цифровой кодекс', en: 'Digital Codex' },
    genre: { ru: 'Киберпанк · Экшен', en: 'Cyberpunk · Action' },
    desc: {
      ru: 'Город помнит всё. Взломайте архивы корпораций и перепишите правила мегаполиса до того, как стихнет дождь.',
      en: 'The city remembers everything. Break into corporate archives and rewrite the rules of the megalopolis before the rain stops.',
    },
  },
  {
    id: 'silence-depths',
    pattern: 'waves',
    title: { ru: 'Тишина глубин', en: 'Silence of the Depths' },
    genre: { ru: 'Хоррор · Исследование', en: 'Horror · Exploration' },
    desc: {
      ru: 'Спуститесь туда, где не долетает свет. Тишина здесь живая — и она очень хочет, чтобы вы остались.',
      en: 'Descend where the light cannot reach. The silence down here is alive — and it really wants you to stay.',
    },
  },
  {
    id: 'dust-sector',
    pattern: 'dunes',
    title: { ru: 'Пыльный сектор', en: 'Dust Sector' },
    genre: { ru: 'Вестерн · Выживание', en: 'Western · Survival' },
    desc: {
      ru: 'Пески поглотили цивилизацию. Соберите отряд, найдите воду и доберитесь до последнего города на карте.',
      en: 'The sands swallowed a civilization. Gather a crew, find water and make it to the last city on the map.',
    },
  },
  {
    id: 'crystal-city',
    pattern: 'crystal',
    title: { ru: 'Хрустальный город', en: 'Crystal City' },
    genre: { ru: 'Фэнтези · Строительство', en: 'Fantasy · Building' },
    desc: {
      ru: 'Постройте город из света и камня. Каждый район меняет небо над ним — и судьбу тех, кто в нём живёт.',
      en: 'Build a city of light and stone. Every district changes the sky above it — and the fate of those who live within.',
    },
  },
  {
    id: 'last-signal',
    pattern: 'signal',
    title: { ru: 'Последний сигнал', en: 'The Last Signal' },
    genre: { ru: 'Триллер · Радио', en: 'Thriller · Radio' },
    desc: {
      ru: 'Вы единственный, кто слышит передачу из будущего. Настройте частоту и успейте изменить сегодняшний день.',
      en: 'You are the only one who can hear a broadcast from the future. Tune the frequency and change today in time.',
    },
  },
  {
    id: 'lightspeed',
    pattern: 'speed',
    title: { ru: 'Скорость света', en: 'Lightspeed' },
    genre: { ru: 'Гонки · Аркада', en: 'Racing · Arcade' },
    desc: {
      ru: 'Трассы парят над облаками, а соперники не знают слова «тормоз». Держитесь за руль и ловите волну.',
      en: 'Tracks float above the clouds and your rivals do not know the word brake. Hold on and catch the wave.',
    },
  },
  {
    id: 'iris-gardens',
    pattern: 'petals',
    title: { ru: 'Сады Айриса', en: 'Iris Gardens' },
    genre: { ru: 'Головоломка · Уют', en: 'Puzzle · Cozy' },
    desc: {
      ru: 'Тихий сад, где каждый цветок — это задача. Соберите свет в букет и верните краски в угасающий мир.',
      en: 'A quiet garden where every flower is a puzzle. Gather light into a bouquet and return colour to a fading world.',
    },
  },
];
