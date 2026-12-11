// ============================================================
// Хранилище профилей, рейтинга и магазина.
// Вся логика — в createStore() и не зависит от базы; база — это только «сохранялка»:
//   SQLite (better-sqlite3 → встроенный node:sqlite → память) хранит JSON профиля.
// Так логику можно целиком тестировать без native-модулей.
// ============================================================
import { randomBytes, randomUUID } from 'node:crypto';
import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import {
  AVATARS, DEFAULT_AVATAR, DEFAULT_FRAME, DEFAULT_RPS_SKIN, DEFAULT_ROLE_SKIN, ECONOMY, FRAMES,
  RPS_SKINS, ROLE_SKINS, SHOP_ITEMS, START_ELO, itemId,
} from '../shared/constants.js';
import { GameError } from './errors.js';
import { MIN_ELO, today } from './economy.js';

/** Проверка достижений после партии. flags: { saves, catches } */
function computeUnlocked(profile, role, won, flags) {
  const u = [];
  if (profile.games >= 1) u.push('first_game');
  if (won && profile.wins >= 1) u.push('first_win');
  if (profile.games >= 10) u.push('games_10');
  if (profile.wins >= 5) u.push('wins_5');
  if (won && (role === 'mafia' || role === 'godfather')) u.push('mafia_win');
  if (won && role === 'maniac') u.push('maniac_win');
  if (flags.saves > 0) u.push('doctor_save');
  if (flags.catches > 0) u.push('detective_catch');
  return u;
}

const cleanName = (name) =>
  String(name ?? '').replace(/[\u0000-\u001f<>]/g, '').trim().slice(0, 16) || 'Безымянный кот';

/** Профиль без секретов (токен — только владельцу при входе) */
const publicProfile = (p, withToken = false) => ({
  id: p.id, name: p.name, avatar: p.avatar, games: p.games, wins: p.wins,
  achievements: [...p.achievements],
  coins: p.coins, elo: p.elo, owned: [...p.owned], equipped: { ...p.equipped },
  tutorialDone: p.tutorialDone, rpsWins: p.rpsWins, rpsGames: p.rpsGames,
  ...(withToken ? { token: p.token } : {}),
});

/** Новый профиль со значениями по умолчанию */
function freshProfile({ name, avatar }) {
  return {
    id: randomUUID().slice(0, 8), token: randomBytes(24).toString('hex'),
    name: cleanName(name), avatar: avatar || DEFAULT_AVATAR,
    games: 0, wins: 0, achievements: [],
    coins: 0, elo: START_ELO, owned: [],
    equipped: { frame: DEFAULT_FRAME, roleSkin: DEFAULT_ROLE_SKIN, rpsSkin: DEFAULT_RPS_SKIN },
    tutorialDone: false, rpsWins: 0, rpsGames: 0, dailyDay: '', createdAt: Date.now(),
  };
}

/** Дополнить старую запись недостающими полями (миграция «на лету») */
function normalize(rec) {
  const f = freshProfile({ name: rec.name, avatar: rec.avatar });
  const p = { ...f, ...rec };
  p.equipped = { ...f.equipped, ...(rec.equipped || {}) };
  p.owned = Array.isArray(rec.owned) ? rec.owned : [];
  p.achievements = Array.isArray(rec.achievements) ? rec.achievements : [];
  return p;
}

const ownsItem = (p, kind, ref, price) => price === 0 || p.owned.includes(itemId(kind, ref));

// ---------------------------------------------------------------
// Логика хранилища
// ---------------------------------------------------------------
/** @param {{ loadAll: () => any[], save: (p: any) => void }} persist */
export function createStore(persist, kind = 'memory') {
  const byId = new Map();
  const byToken = new Map();
  for (const rec of persist.loadAll()) {
    const p = normalize(rec);
    byId.set(p.id, p);
    byToken.set(p.token, p);
  }
  const need = (id) => {
    const p = byId.get(id);
    if (!p) throw new GameError('Профиль не найден');
    return p;
  };
  const save = (p) => { try { persist.save(p); } catch (e) { console.error('Не удалось сохранить профиль', e); } };

  const rankedRows = () =>
    [...byId.values()]
      .filter((p) => p.games > 0)
      .sort((a, b) => b.elo - a.elo || b.wins - a.wins || a.name.localeCompare(b.name))
      .map((p, i) => ({
        rank: i + 1, id: p.id, name: p.name, avatar: p.avatar, frame: p.equipped.frame,
        elo: p.elo, games: p.games, wins: p.wins,
      }));

  return {
    kind,

    /** Есть ли профиль с таким токеном (код восстановления) */
    hasToken(token) { return byToken.has(String(token ?? '')); },

    /** Вход по токену либо создание нового профиля */
    login({ token, name, avatar }) {
      let p = token ? byToken.get(String(token)) : undefined;
      if (!p) {
        p = freshProfile({ name, avatar });
        byId.set(p.id, p);
        byToken.set(p.token, p);
        save(p);
      }
      return publicProfile(p, true);
    },

    get(id) {
      const p = byId.get(id);
      return p ? publicProfile(p) : null;
    },

    /** Имя и аватар (аватар должен быть бесплатным или купленным) */
    update(id, { name, avatar }) {
      const p = need(id);
      p.name = cleanName(name);
      const av = AVATARS.find((a) => a.id === avatar);
      if (av && ownsItem(p, 'avatar', av.id, av.price)) p.avatar = av.id;
      save(p);
      return publicProfile(p);
    },

    /** Ежедневный бонус: раз в календарный день. Возвращает { bonus, profile } */
    claimDaily(id, day = today()) {
      const p = need(id);
      let bonus = 0;
      if (p.dailyDay !== day) {
        p.dailyDay = day;
        p.coins += ECONOMY.dailyBonus;
        bonus = ECONOMY.dailyBonus;
        save(p);
      }
      return { bonus, profile: publicProfile(p) };
    },

    /** Изменить баланс. Бросает GameError, если монет не хватает. Возвращает новый баланс */
    addCoins(id, delta) {
      const p = need(id);
      if (p.coins + delta < 0) throw new GameError('Не хватает мяу-коинов 🪙');
      p.coins += delta;
      save(p);
      return p.coins;
    },

    /** Купить товар из магазина */
    buy(id, itemKey) {
      const p = need(id);
      const item = SHOP_ITEMS.find((i) => i.id === itemKey);
      if (!item) throw new GameError('Такого товара нет');
      if (p.owned.includes(item.id)) throw new GameError('Это у тебя уже есть 😺');
      if (p.coins < item.price) throw new GameError(`Не хватает мяу-коинов: нужно ${item.price} 🪙`);
      p.coins -= item.price;
      p.owned.push(item.id);
      save(p);
      return publicProfile(p);
    },

    /** Надеть купленное: slot = avatar | frame | roleSkin | rpsSkin */
    equip(id, slot, ref) {
      const p = need(id);
      const catalogs = { avatar: AVATARS, frame: FRAMES, roleSkin: ROLE_SKINS, rpsSkin: RPS_SKINS };
      const cat = catalogs[slot];
      if (!cat) throw new GameError('Неизвестный слот');
      const item = cat.find((x) => x.id === ref);
      if (!item) throw new GameError('Такого предмета нет');
      if (!ownsItem(p, slot, ref, item.price)) throw new GameError('Сначала купи это в магазине 🛍️');
      if (slot === 'avatar') p.avatar = ref;
      else p.equipped[slot] = ref;
      save(p);
      return publicProfile(p);
    },

    /** Итог партии: статистика, рейтинг, монеты, достижения */
    recordGame(id, { role, won, saves = 0, catches = 0, eloDelta = 0, coins = 0 }) {
      const p = need(id);
      p.games += 1;
      if (won) p.wins += 1;
      const before = p.elo;
      p.elo = Math.max(MIN_ELO, p.elo + eloDelta);
      p.coins += coins;
      const unlocked = computeUnlocked(p, role, won, { saves, catches }).filter((c) => !p.achievements.includes(c));
      p.achievements.push(...unlocked);
      save(p);
      return { profile: publicProfile(p), unlocked, eloDelta: p.elo - before };
    },

    /** Итог дуэли/турнира КНБ */
    recordRps(id, { won = false, champion = false } = {}) {
      const p = need(id);
      p.rpsGames += 1;
      if (won) p.rpsWins += 1;
      const unlocked = [];
      if (won && !p.achievements.includes('rps_win')) unlocked.push('rps_win');
      if (champion && !p.achievements.includes('champion')) unlocked.push('champion');
      p.achievements.push(...unlocked);
      save(p);
      return { profile: publicProfile(p), unlocked };
    },

    /** Обучение пройдено: награда выдаётся один раз */
    finishTutorial(id) {
      const p = need(id);
      let reward = 0;
      const unlocked = [];
      if (!p.tutorialDone) {
        p.tutorialDone = true;
        p.coins += ECONOMY.tutorialCoins;
        reward = ECONOMY.tutorialCoins;
        if (!p.achievements.includes('tutorial')) { p.achievements.push('tutorial'); unlocked.push('tutorial'); }
        save(p);
      }
      return { profile: publicProfile(p), reward, unlocked };
    },

    /** Таблица лидеров (только те, кто сыграл хотя бы одну партию) */
    leaderboard(limit = 20) { return rankedRows().slice(0, limit); },
    rowFor(id) { return rankedRows().find((r) => r.id === id) ?? null; },
  };
}

// ---------------------------------------------------------------
// «Сохранялки»
// ---------------------------------------------------------------
const memoryPersist = { loadAll: () => [], save: () => {} };
export function createMemoryStore() { return createStore(memoryPersist, 'memory'); }

/** SQLite: таблица profiles_v2 (id, token, data JSON). Старые таблицы v1 переносятся один раз */
function sqlitePersist(db) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS profiles_v2 (
      id TEXT PRIMARY KEY,
      token TEXT UNIQUE NOT NULL,
      data TEXT NOT NULL,
      updated_at INTEGER NOT NULL
    );
  `);
  const qAll = db.prepare('SELECT data FROM profiles_v2');
  const qSave = db.prepare(
    'INSERT INTO profiles_v2 (id, token, data, updated_at) VALUES (?,?,?,?) ' +
    'ON CONFLICT(id) DO UPDATE SET data = excluded.data, updated_at = excluded.updated_at',
  );
  const save = (p) => { qSave.run(p.id, p.token, JSON.stringify(p), Date.now()); };

  // Перенос профилей из старой версии (таблицы profiles + achievements), если они есть
  try {
    const has = (name) => db.prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name = ?").get(name);
    if (has('profiles') && qAll.all().length === 0) {
      const ach = has('achievements') ? db.prepare('SELECT profile_id, code FROM achievements').all() : [];
      for (const row of db.prepare('SELECT * FROM profiles').all()) {
        const p = normalize({
          id: row.id, token: row.token, name: row.name, avatar: row.avatar,
          games: row.games, wins: row.wins, createdAt: row.created_at,
          achievements: ach.filter((a) => a.profile_id === row.id).map((a) => a.code),
        });
        // старые эмодзи-аватары заменяем на карточку по умолчанию
        if (!AVATARS.some((a) => a.id === p.avatar)) p.avatar = DEFAULT_AVATAR;
        save(p);
      }
    }
  } catch (err) {
    console.warn('Перенос старых профилей не удался:', err.message);
  }

  return {
    loadAll: () => qAll.all().map((r) => JSON.parse(r.data)),
    save,
  };
}

/** Открыть основное хранилище: better-sqlite3 → node:sqlite → память */
export async function openStore(file = 'data/murfia.db') {
  const open = async (make, label) => {
    if (file !== ':memory:') mkdirSync(dirname(file), { recursive: true });
    const db = await make(file);
    try { db.exec('PRAGMA journal_mode = WAL'); } catch { /* не критично */ }
    const store = createStore(sqlitePersist(db), 'sqlite');
    console.log(`🗄️  SQLite готов (${label}): ${file}`);
    return store;
  };
  try {
    return await open(async (f) => new (await import('better-sqlite3')).default(f), 'better-sqlite3');
  } catch (err1) {
    try {
      return await open(async (f) => new (await import('node:sqlite')).DatabaseSync(f), 'node:sqlite');
    } catch (err2) {
      console.warn(`⚠️  SQLite недоступен (${err1.message}; ${err2.message}). Профили хранятся в памяти до перезапуска.`);
      return createMemoryStore();
    }
  }
}

export { cleanName };
