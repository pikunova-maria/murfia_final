// ============================================================
// Общие константы игры «МУР-ФИЯ». Используются и сервером, и клиентом.
// Файл написан на чистом JS (чтобы сервер мог импортировать его без сборки),
// типы лежат рядом в constants.d.ts.
// ============================================================

export const MIN_PLAYERS = 6;
export const MAX_PLAYERS = 12;

/** Все роли игры */
export const ROLES = ['civilian', 'mafia', 'godfather', 'doctor', 'detective', 'cupid', 'maniac'];

/** Описание ролей: название, эмодзи, команда, краткое правило */
export const ROLE_META = {
  civilian: {
    name: 'Мирный кот', emoji: '🐈', team: 'town',
    desc: 'Обычный житель Мурграда. Ночью спит, днём ищет Чёрных Котов и голосует.',
  },
  mafia: {
    name: 'Чёрный Кот', emoji: '🐈‍⬛', team: 'mafia',
    desc: 'Член банды. Ночью вместе с бандой выбирает жертву, днём притворяется мирным.',
  },
  godfather: {
    name: 'Дон Кото', emoji: '😼', team: 'mafia',
    desc: 'Главарь банды. Детектив видит его мирным. При ничьей в банде решает он.',
  },
  doctor: {
    name: 'Кот-Доктор', emoji: '🩺', team: 'town',
    desc: 'Каждую ночь лечит одного кота (можно себя), но не одного и того же две ночи подряд.',
  },
  detective: {
    name: 'Кот-Детектив', emoji: '🕵️', team: 'town',
    desc: 'Каждую ночь проверяет одного кота: мирный он или из банды. Дон Кото для него «мирный».',
  },
  cupid: {
    name: 'Кот-Купидон', emoji: '💘', team: 'town',
    desc: 'В первую ночь связывает любовью двух котов. Если один умрёт, второй умрёт от тоски.',
  },
  maniac: {
    name: 'Кот-Маньяк', emoji: '🧙', team: 'maniac',
    desc: 'Играет сам за себя. Убивает каждую ночь. Побеждает, если останется один.',
  },
};

/** Тексты карты роли: подзаголовок и «особенности роли» (точно по правилам игры) */
export const ROLE_CARD = {
  civilian: {
    subtitle: 'граждане города',
    perks: ['Главная сила города', 'Ночью спит, днём голосует на собраниях', 'Должен найти и изгнать Чёрных Котов'],
  },
  mafia: {
    subtitle: 'банда Чёрных Котов',
    perks: ['Ночью банда выбирает жертву', 'Есть свой ночной чат банды', 'Днём притворяется мирным'],
  },
  godfather: {
    subtitle: 'босс мафии',
    perks: ['Управляет бандой: при ничьей решает он', 'Детектив видит его «мирным»', 'Знает всех Чёрных Котов'],
  },
  doctor: {
    subtitle: 'спаситель сметаны',
    perks: ['Каждую ночь лечит одного кота', 'Может вылечить и себя', 'Нельзя лечить одного и того же две ночи подряд'],
  },
  detective: {
    subtitle: 'главный борец с мафией',
    perks: ['Каждую ночь проверяет одного кота', 'Узнаёт: мирный он или из банды', 'Дон Кото и Маньяк для него «мирные»'],
  },
  cupid: {
    subtitle: 'специальная роль',
    perks: ['В первую ночь связывает любовью двух котов', 'Умирает один — второй умирает от тоски', 'Играет за мирных'],
  },
  maniac: {
    subtitle: 'играет сам за себя',
    perks: ['Убивает одного кота каждую ночь', 'Не в банде и не в городе', 'Побеждает, если останется один'],
  },
};

/** Цель каждой команды */
export const TEAM_GOAL = {
  town: 'Изгнать всех Чёрных Котов и Маньяка.',
  mafia: 'Остаться в большинстве: Чёрных Котов должно стать не меньше остальных.',
  maniac: 'Остаться в Мурграде в одиночестве.',
};

/** Команды */
export const TEAM_META = {
  town: { name: 'Мирные пушистики', emoji: '😺' },
  mafia: { name: 'Чёрные Коты', emoji: '🐈‍⬛' },
  maniac: { name: 'Кот-Маньяк', emoji: '🧙' },
  draw: { name: 'Ничья', emoji: '🙀' },
};

/**
 * Аватары — карточки пород кошек. Файлы лежат в public/cats/:
 *   <id>.jpg      — вся карточка (для выбора в профиле)
 *   <id>-face.jpg — квадратная «мордочка» (для кружков за столом, в чате, голосовании)
 */
export const AVATARS = [
  // бесплатные карточки пород
  { id: 'russian-blue', breed: 'Русская голубая', price: 0 },
  { id: 'maine-coon', breed: 'Мэйн-кун', price: 0 },
  { id: 'sphynx', breed: 'Сфинкс', price: 0 },
  { id: 'abyssinian', breed: 'Абиссинская кошка', price: 0 },
  { id: 'devon-rex', breed: 'Девон-рекс', price: 0 },
  { id: 'exotic', breed: 'Экзот', price: 0 },
  { id: 'bengal', breed: 'Бенгальская кошка', price: 0 },
  { id: 'ragdoll', breed: 'Рэгдолл', price: 0 },
  // эксклюзивные герои (магазин): рисунок — мордочка с карты роли
  { id: 'glasses', breed: 'Кот в очках', price: 120 },
  { id: 'taster', breed: 'Кот-Дегустатор', price: 150 },
  { id: 'shadow', breed: 'Чёрный кот', price: 180 },
  { id: 'march', breed: 'Мартовский кот', price: 200 },
  { id: 'sheriff', breed: 'Шериф-сыщик', price: 220 },
  { id: 'boss', breed: 'Кот-Злодей', price: 300 },
  { id: 'don', breed: 'Крёстный отец', price: 350 },
];
export const AVATAR_IDS = AVATARS.map((a) => a.id);
/** Бесплатные аватары — доступны всем с первого входа */
export const FREE_AVATAR_IDS = AVATARS.filter((a) => a.price === 0).map((a) => a.id);
export const DEFAULT_AVATAR = AVATAR_IDS[0];

/** Рамки профиля: bg — сплошной цвет или градиент, glow — цвет свечения */
export const FRAMES = [
  { id: 'gold', name: 'Золотая', price: 0, bg: '#C9A45C', glow: null },
  { id: 'silver', name: 'Серебряная', price: 80, bg: 'linear-gradient(135deg,#f5f7fa,#9aa5b4,#e8edf3)', glow: null },
  { id: 'emerald', name: 'Изумрудная', price: 120, bg: 'linear-gradient(135deg,#7ef0b0,#0f8f5a)', glow: 'rgba(60,220,140,.55)' },
  { id: 'neon', name: 'Неоновая', price: 160, bg: 'linear-gradient(135deg,#ff4ecd,#4ee1ff)', glow: 'rgba(110,200,255,.7)' },
  { id: 'flame', name: 'Огненная', price: 200, bg: 'linear-gradient(135deg,#ffd23f,#ff6b1a,#d7263d)', glow: 'rgba(255,120,40,.65)' },
  { id: 'royal', name: 'Королевская', price: 250, bg: 'linear-gradient(135deg,#f6e27a,#b8860b,#f6e27a)', glow: 'rgba(250,220,100,.6)' },
  { id: 'rainbow', name: 'Радужная', price: 300, bg: 'conic-gradient(#ff5f6d,#ffc371,#fff95b,#5bff8a,#5bc8ff,#b05bff,#ff5f6d)', glow: 'rgba(255,255,255,.45)' },
];
export const DEFAULT_FRAME = 'gold';

/** Скины карт ролей: рамка карты и фильтр рисунка */
export const ROLE_SKINS = [
  { id: 'classic', name: 'Классика', price: 0, border: '#C9A45C', filter: 'none', bg: '#16243E' },
  { id: 'gold', name: 'Золотая карта', price: 300, border: '#F2D27A', filter: 'sepia(.35) saturate(1.25) brightness(1.05)', bg: '#2b2210' },
  { id: 'night', name: 'Ночная карта', price: 250, border: '#7aa2ff', filter: 'hue-rotate(195deg) saturate(.85)', bg: '#0b1430' },
  { id: 'crimson', name: 'Багровая карта', price: 350, border: '#e45b6a', filter: 'hue-rotate(-28deg) saturate(1.3) contrast(1.05)', bg: '#2a0f16' },
];
export const DEFAULT_ROLE_SKIN = 'classic';

/** Скины карт «Камень-Ножницы-Бумага»: картинки лежат в public/rps/<id>/<ход>.jpg */
export const RPS_SKINS = [
  { id: 'classic', name: 'Классические лапы', price: 0 },
  { id: 'gold', name: 'Золотые лапы', price: 200 },
  { id: 'moon', name: 'Лунные лапы', price: 200 },
  { id: 'web', name: 'Паутинные лапы', price: 250 },
];
export const DEFAULT_RPS_SKIN = 'classic';

/** Ходы КНБ и кто кого бьёт */
export const RPS_MOVES = ['rock', 'scissors', 'paper'];
export const RPS_NAMES = { rock: 'Камень', scissors: 'Ножницы', paper: 'Бумага' };
export const RPS_BEATS = { rock: 'scissors', scissors: 'paper', paper: 'rock' };

/** Идентификатор товара: «вид:ссылка», например avatar:boss, frame:neon */
export const itemId = (kind, ref) => `${kind}:${ref}`;

/** Весь каталог магазина (платные товары) */
export const SHOP_ITEMS = [
  ...AVATARS.filter((a) => a.price > 0).map((a) => ({ id: itemId('avatar', a.id), kind: 'avatar', ref: a.id, name: a.breed, price: a.price })),
  ...FRAMES.filter((f) => f.price > 0).map((f) => ({ id: itemId('frame', f.id), kind: 'frame', ref: f.id, name: f.name, price: f.price })),
  ...ROLE_SKINS.filter((f) => f.price > 0).map((f) => ({ id: itemId('roleSkin', f.id), kind: 'roleSkin', ref: f.id, name: f.name, price: f.price })),
  ...RPS_SKINS.filter((f) => f.price > 0).map((f) => ({ id: itemId('rpsSkin', f.id), kind: 'rpsSkin', ref: f.id, name: f.name, price: f.price })),
];

/** Экономика («мяу-коины») */
export const ECONOMY = {
  dailyBonus: 100,
  winCoins: 30,
  lossCoins: 10,
  tutorialCoins: 50,
  betAmounts: [10, 25, 50],
};

/** КНБ-турнир: размеры сетки, взносы и призы (без взноса приз фиксированный) */
export const TOURNEY = {
  sizes: [4, 8],
  fees: [0, 20, 50],
  freePrize: { 4: 60, 8: 120 },
};

/** Рейтинг (ELO) и ранги */
export const START_ELO = 1000;
export const RANKS = [
  { min: 0, name: 'Бродячий котёнок', emoji: '🐱' },
  { min: 900, name: 'Дворовый кот', emoji: '😺' },
  { min: 1050, name: 'Домашний мурлыка', emoji: '😸' },
  { min: 1200, name: 'Усатый сыщик', emoji: '😼' },
  { min: 1350, name: 'Полосатый авторитет', emoji: '🐯' },
  { min: 1500, name: 'Легенда Мурграда', emoji: '🦁' },
];
/** Ранг по рейтингу */
export function rankOf(elo) {
  let r = RANKS[0];
  for (const x of RANKS) if (elo >= x.min) r = x;
  return r;
}

/** Эмодзи-реакции на реплики в чате */
export const REACTIONS = ['🐾', '😻', '😹', '🙀', '😾', '🥛', '🐟', '🧶'];

/** Стикеры-котики для чата (картинки лежат в public/stickers/<id>.png) */
export const STICKERS = [
  { id: 'highfive', name: 'Дай пять!' },
  { id: 'hmm', name: 'Хммм…' },
  { id: 'love', name: 'Люблю' },
  { id: 'sleepy', name: 'Сплю' },
  { id: 'wash', name: 'Умываюсь' },
  { id: 'bowl', name: 'Корми!' },
  { id: 'heart', name: 'Сердечко' },
  { id: 'scared', name: 'Шипящий' },
];

/** Настройки комнаты: границы и значения по умолчанию */
export const ROOM_LIMITS = { day: [30, 300], vote: [10, 90], nightScale: [0.5, 2], passwordLen: 12 };
export const DEFAULT_ROOM_SETTINGS = {
  mode: 'classic',          // classic | tv (Мурфия-ТВ: хозяин — ведущий)
  rpsTiebreak: true,        // ничья в голосовании → дуэль КНБ
  bets: true,               // ставки мяу-коинами на дуэли
  day: 120,
  vote: 30,
  nightScale: 1,
  roles: { mafia: 0, doctor: 'auto', detective: 'auto', cupid: 'auto', maniac: 'auto' },
};

/** Имена для ИИ-котов */
export const BOT_NAMES = [
  'Барсик', 'Мурка', 'Васька', 'Пушок', 'Снежок', 'Рыжик', 'Тимка', 'Багира',
  'Кузя', 'Мотя', 'Симба', 'Нюся', 'Леопольд', 'Матроскин', 'Бегемот', 'Бусинка',
];

/** Достижения профиля */
export const ACHIEVEMENTS = [
  { code: 'first_game', emoji: '🐾', title: 'Первые лапки', desc: 'Сыграть первую партию' },
  { code: 'first_win', emoji: '🏆', title: 'Первая сметана', desc: 'Выиграть первую партию' },
  { code: 'games_10', emoji: '😻', title: 'Завсегдатай', desc: 'Сыграть 10 партий' },
  { code: 'wins_5', emoji: '👑', title: 'Король крыш', desc: 'Одержать 5 побед' },
  { code: 'mafia_win', emoji: '🐈‍⬛', title: 'Тёмная сторона', desc: 'Победить за Чёрных Котов' },
  { code: 'maniac_win', emoji: '🧙', title: 'Кот, который гулял сам по себе', desc: 'Победить за Маньяка' },
  { code: 'doctor_save', emoji: '🩺', title: 'Девять жизней', desc: 'Спасти кота доктором' },
  { code: 'detective_catch', emoji: '🕵️', title: 'Острый нюх', desc: 'Найти Чёрного Кота детективом' },
  { code: 'tutorial', emoji: '🎓', title: 'Кот-ученик', desc: 'Пройти обучение' },
  { code: 'rps_win', emoji: '✊', title: 'Король лапок', desc: 'Выиграть дуэль КНБ' },
  { code: 'champion', emoji: '🏅', title: 'Чемпион КНБ', desc: 'Выиграть КНБ-турнир' },
];

/**
 * Набор ролей для партии из n игроков (6..12).
 * Баланс: мафия ≈ 1/4–1/3 стола (только Дон до 8 игроков), всегда есть доктор и детектив,
 * купидон с 8 игроков, маньяк с 9.
 * @param {number} n
 * @returns {string[]}
 */
export function buildRoleList(n) {
  const roles = ['godfather'];
  const extraMafia = n >= 11 ? 2 : n >= 9 ? 1 : 0;
  for (let i = 0; i < extraMafia; i++) roles.push('mafia');
  roles.push('doctor', 'detective');
  if (n >= 8) roles.push('cupid');
  if (n >= 9) roles.push('maniac');
  while (roles.length < n) roles.push('civilian');
  return roles.slice(0, n);
}

/**
 * Состав ролей с учётом настроек хозяина.
 * cfg.mafia: 0 = авто, иначе число мафиози (с Доном), не больше половины стола минус один.
 * cfg.doctor / detective / cupid / maniac: 'auto' | 'on' | 'off'.
 * Всегда остаётся хотя бы один мирный кот.
 * @param {number} n
 * @param {{ mafia?: number, doctor?: string, detective?: string, cupid?: string, maniac?: string }} [cfg]
 * @returns {string[]}
 */
export function buildRoleListCustom(n, cfg = {}) {
  const base = buildRoleList(n);
  const autoMafia = base.filter((r) => r === 'mafia' || r === 'godfather').length;
  const maxMafia = Math.max(1, Math.floor((n - 1) / 2));
  const mafia = Math.min(maxMafia, Math.max(1, Math.floor(Number(cfg.mafia)) || autoMafia));
  const roles = ['godfather'];
  for (let i = 1; i < mafia; i++) roles.push('mafia');
  const flag = (key, autoOn) => (cfg[key] === 'on' ? true : cfg[key] === 'off' ? false : autoOn);
  const specials = [
    ['doctor', flag('doctor', true)],
    ['detective', flag('detective', true)],
    ['cupid', flag('cupid', base.includes('cupid'))],
    ['maniac', flag('maniac', base.includes('maniac'))],
  ];
  for (const [role, on] of specials) if (on && roles.length < n - 1) roles.push(role);
  while (roles.length < n) roles.push('civilian');
  return roles.slice(0, n);
}

/** Привести настройки комнаты к допустимым значениям (сервер и клиент используют одно и то же) */
export function sanitizeRoomSettings(input = {}, prev = DEFAULT_ROOM_SETTINGS) {
  const num = (v, [lo, hi], d) => {
    const x = Number(v);
    return Number.isFinite(x) ? Math.min(hi, Math.max(lo, x)) : d;
  };
  const tri = (v, d) => (v === 'on' || v === 'off' || v === 'auto' ? v : d);
  const r = { ...DEFAULT_ROOM_SETTINGS.roles, ...(prev.roles || {}), ...(input.roles || {}) };
  return {
    mode: input.mode === 'tv' || input.mode === 'classic' ? input.mode : prev.mode,
    rpsTiebreak: input.rpsTiebreak === undefined ? prev.rpsTiebreak : !!input.rpsTiebreak,
    bets: input.bets === undefined ? prev.bets : !!input.bets,
    day: Math.round(num(input.day, ROOM_LIMITS.day, prev.day)),
    vote: Math.round(num(input.vote, ROOM_LIMITS.vote, prev.vote)),
    nightScale: Math.round(num(input.nightScale, ROOM_LIMITS.nightScale, prev.nightScale) * 100) / 100,
    roles: {
      mafia: Math.max(0, Math.min(5, Math.floor(Number(r.mafia)) || 0)),
      doctor: tri(r.doctor, 'auto'),
      detective: tri(r.detective, 'auto'),
      cupid: tri(r.cupid, 'auto'),
      maniac: tri(r.maniac, 'auto'),
    },
  };
}
