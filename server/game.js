// ============================================================
// Игровое ядро «МУР-ФИЯ»: комнаты, фазы, роли, голосование, победа, рейтинг.
// Не зависит от Socket.IO: общается с игроками через «хаб»
//   hub.emit(socketId, event, payload)  — отправить событие одному сокету
//   hub.roomsChanged()                  — список комнат изменился
// Благодаря этому ядро целиком тестируется без сети (server/test/simulate.mjs).
// Дуэли КНБ и разминка лежат в room-rps.js (подмешиваются в Room).
// ============================================================
import { randomUUID } from 'node:crypto';
import {
  MIN_PLAYERS, MAX_PLAYERS, ROLE_META, TEAM_META, BOT_NAMES, FREE_AVATAR_IDS, DEFAULT_AVATAR, DEFAULT_FRAME,
  DEFAULT_ROOM_SETTINGS, REACTIONS, STICKERS, ROOM_LIMITS, START_ELO, buildRoleListCustom, sanitizeRoomSettings,
} from '../shared/constants.js';
import { DUR, SPEED, STEPS, STEP_ROLES, isMafia, teamOf } from './config.js';
import T, { pick } from './texts.js';
import { Bots } from './bots.js';
import { GameError } from './errors.js';
import { BetBook } from './rps.js';
import { coinsFor, computeElo } from './economy.js';
import { rpsMixin } from './room-rps.js';
import { TourneyRoom } from './tourney.js';

export { GameError };

export const shuffle = (arr) => {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
};

const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export const genCode = () => Array.from({ length: 5 }, () => CODE_ALPHABET[Math.floor(Math.random() * CODE_ALPHABET.length)]).join('');

/** Чистка текста чата */
const cleanText = (t) => String(t ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 200);
const MEOW_RE = /^(мя|мяу|мур|мрр|мр|фыр|мау)/i;
const cleanPassword = (p) => String(p ?? '').replace(/[\u0000-\u001f]/g, '').trim().slice(0, ROOM_LIMITS.passwordLen);

/** Длительности фаз для комнаты с учётом настроек хозяина (или короткие — для обучения) */
function buildDur(settings, tutorial) {
  if (tutorial) {
    return {
      ...DUR, reveal: 5, day: 20, vote: 12, execution: 3, morning: 4, fakeStep: 1,
      steps: { cupid: 4, mafia: 4, maniac: 4, doctor: 20, detective: 4 },
    };
  }
  const k = settings.nightScale;
  return {
    ...DUR, day: settings.day, vote: settings.vote,
    steps: Object.fromEntries(Object.entries(DUR.steps).map(([name, sec]) => [name, Math.max(6, Math.round(sec * k))])),
  };
}

const escapeRe = (t) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

function makePlayer(profile, isBot = false) {
  return {
    id: profile.id, name: profile.name, avatar: profile.avatar,
    frame: profile.equipped?.frame ?? DEFAULT_FRAME, elo: isBot ? null : (profile.elo ?? START_ELO),
    isBot, left: false, autopilot: false,
    socketId: null, connected: isBot, dcTimer: null,
    role: null, alive: true, lover: null,
    investigations: [], stats: { saves: 0, catches: 0 }, lastChat: 0,
  };
}

/** Зритель или ведущий: не играет, но видит стол */
function makeSpectator(src) {
  return {
    id: src.id, name: src.name, avatar: src.avatar, frame: src.frame ?? DEFAULT_FRAME, elo: src.elo ?? null,
    isSpectator: true, isBot: false,
    socketId: src.socketId ?? null, connected: src.connected ?? false, dcTimer: src.dcTimer ?? null, lastChat: 0,
  };
}

const freshNight = () => ({ mafia: new Map(), maniac: null, doctor: null, detective: null, cupid: null, acted: new Set() });

export class Room {
  constructor(manager, opts) {
    const { code, hostId, maxPlayers, isPublic, speed = SPEED, password = '', settings, tutorial = false } = opts;
    this.manager = manager;
    this.code = code;
    this.hostId = hostId;
    this.maxPlayers = Math.min(MAX_PLAYERS, Math.max(MIN_PLAYERS, maxPlayers | 0 || MAX_PLAYERS));
    this.isPublic = !!isPublic;
    this.password = cleanPassword(password);
    this.settings = sanitizeRoomSettings(settings ?? {}, DEFAULT_ROOM_SETTINGS);
    this.tutorial = !!tutorial;
    this.dur = buildDur(this.settings, this.tutorial);
    this.speed = speed;

    /** @type {Map<string, any>} */
    this.players = new Map();
    /** Зрители и ведущий (не входят в players) */
    this.spectators = new Map();
    this.narratorId = null;
    this.phase = 'lobby';
    this.day = 0;
    this.night = 0;
    this.stepIdx = -1;
    this.step = null;
    this.stepActive = false;
    this.stepStartedAt = 0;
    this.phaseEndsAt = null;
    this.timer = null;
    this.pendingCb = null;       // что сделает таймер, когда сработает (нужно ведущему для «дальше»)
    this.earlyEnd = false;

    this.votes = new Map();      // voterId → targetId|null
    this.nightState = freshNight();
    this.skipVotes = new Set();  // кто хочет перейти к голосованию
    this.lastHealed = null;
    this.cupidUsed = false;
    this.lastMorning = null;     // { deaths, saved } — для подсказок обучения
    this.claims = new Map();     // «клеймы» ботов: id → роль, которой назвался (блеф)

    this.chatLog = [];
    this.chatSeq = 0;
    this.winner = null;
    this.winners = [];
    this.results = new Map();    // id → { eloDelta, elo, coins } после партии
    this.emptySince = null;
    this.destroyed = false;
    this.bots = new Bots(this);
    this.bets = new BetBook(manager.store);
    this.initRps();              // дуэль и разминка (room-rps.js)
  }

  // ---------------------------------------------------------------
  // Вспомогательное
  // ---------------------------------------------------------------
  /** Секунды игрового времени → миллисекунды реальные (с учётом ускорения) */
  ms(sec) { return (sec * 1000) / this.speed; }
  get(id) { return this.players.get(id); }
  need(id) {
    const p = this.players.get(id);
    if (!p) {
      if (this.spectators.has(id)) throw new GameError('Зрители только смотрят 👀');
      throw new GameError('Тебя нет в этой комнате');
    }
    return p;
  }
  alive() { return [...this.players.values()].filter((p) => p.alive); }
  humans() { return [...this.players.values()].filter((p) => !p.isBot); }
  connectedHumans() { return this.humans().filter((p) => p.connected); }
  isAuto(p) { return p.isBot || p.autopilot; }
  /** Все, кто получает события: игроки, зрители, ведущий */
  everyone() { return [...this.players.values(), ...this.spectators.values()]; }
  viewerOf(id) { return this.players.get(id) ?? this.spectators.get(id); }
  connectedMembers() { return this.everyone().filter((m) => !m.isBot && m.connected); }

  /** Выполнить функцию, не уронив процесс из таймера */
  guard(fn) {
    try { fn(); } catch (err) { console.error(`[комната ${this.code}]`, err); }
  }

  // ---------------------------------------------------------------
  // Таймеры
  // ---------------------------------------------------------------
  clearTimer() {
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
    this.pendingCb = null;
    this.earlyEnd = false;
  }

  /** Запланировать переход через sec игровых секунд */
  schedule(sec, cb) {
    this.clearTimer();
    const delay = this.ms(sec);
    this.phaseEndsAt = Date.now() + delay;
    this.pendingCb = cb;
    this.timer = setTimeout(() => { this.timer = null; this.pendingCb = null; if (!this.destroyed) this.guard(cb); }, delay);
  }

  /** Досрочное завершение: когда все сделали ход. Не раньше, чем через ~1.2с, и не раньше «минимума» шага */
  finishSoon(cb, minSinceMs = 0) {
    if (this.earlyEnd) return;
    const at = Math.max(Date.now() + this.ms(1.2), minSinceMs);
    if (this.phaseEndsAt && at >= this.phaseEndsAt) return; // и так скоро закончится
    this.earlyEnd = true;
    if (this.timer) clearTimeout(this.timer);
    this.phaseEndsAt = at;
    this.pendingCb = cb;
    this.timer = setTimeout(() => { this.timer = null; this.pendingCb = null; this.earlyEnd = false; if (!this.destroyed) this.guard(cb); }, at - Date.now());
    this.broadcast();
  }

  setPhase(phase, seconds, cb) {
    this.clearTimer();
    this.bots.clear();
    this.phase = phase;
    if (phase !== 'night') { this.step = null; this.stepActive = false; }
    if (seconds) this.schedule(seconds, cb);
    else this.phaseEndsAt = null;
  }

  // ---------------------------------------------------------------
  // Подключение, выход, боты, зрители
  // ---------------------------------------------------------------
  addHuman(profile) {
    if (this.phase !== 'lobby') throw new GameError('Партия уже идёт — зайди зрителем 👀');
    if (this.players.size >= this.maxPlayers) throw new GameError('В комнате нет места: все подушки заняты 😿');
    const p = makePlayer(profile);
    this.players.set(p.id, p);
    this.systemMsg(`${p.name} запрыгнул в комнату 🐾`);
    return p;
  }

  /** Зритель: смотрит партию без права действовать */
  addSpectator(profile) {
    if (this.tutorial) throw new GameError('В обучение зрителей не пускают');
    const sp = makeSpectator({ id: profile.id, name: profile.name, avatar: profile.avatar, frame: profile.equipped?.frame, elo: profile.elo });
    this.spectators.set(sp.id, sp);
    this.systemMsg(`${sp.name} смотрит партию из-за занавески 👀`);
    return sp;
  }

  addBot(requesterId) {
    if (requesterId !== this.hostId) throw new GameError('Ботов добавляет только хозяин комнаты');
    if (this.phase !== 'lobby') throw new GameError('Ботов можно позвать только в лобби');
    if (this.players.size >= this.maxPlayers) throw new GameError('В комнате нет места');
    this.spawnBot();
    this.broadcast();
    this.manager.roomsChanged();
  }

  spawnBot() {
    const used = new Set([...this.players.values()].map((p) => p.name));
    const free = BOT_NAMES.filter((n) => !used.has(n));
    const name = free.length ? pick(free) : `Кот-${Math.floor(Math.random() * 900 + 100)}`;
    const usedAv = new Set([...this.players.values()].map((p) => p.avatar));
    const freeAv = FREE_AVATAR_IDS.filter((x) => !usedAv.has(x)); // стараемся не повторять породы за столом
    const bot = makePlayer({ id: `bot_${randomUUID().slice(0, 6)}`, name, avatar: pick(freeAv.length ? freeAv : FREE_AVATAR_IDS) }, true);
    this.players.set(bot.id, bot);
    this.systemMsg(`${bot.name} 🤖 (ИИ-кот) присоединился к столу`);
    return bot;
  }

  kickBot(requesterId, botId) {
    if (requesterId !== this.hostId) throw new GameError('Только хозяин комнаты может выгнать бота');
    if (this.phase !== 'lobby') throw new GameError('Нельзя в разгар партии');
    const b = this.players.get(botId);
    if (!b || !b.isBot) throw new GameError('Такого бота нет');
    this.players.delete(botId);
    this.broadcast();
    this.manager.roomsChanged();
  }

  /** Сокет игрока (пере)подключился */
  connect(playerId, socketId) {
    const p = this.viewerOf(playerId);
    if (!p) throw new GameError('Тебя нет в этой комнате');
    if (p.dcTimer) { clearTimeout(p.dcTimer); p.dcTimer = null; }
    p.socketId = socketId;
    p.connected = true;
    p.autopilot = false;
    this.emptySince = null;
    this.hub.emit(socketId, 'chat:history', this.chatLog.filter((m) => this.canSee(p, m)));
    this.sendState(p);
  }

  /** Сокет отвалился. Если это уже не актуальный сокет игрока — игнорируем */
  disconnect(playerId, socketId) {
    const p = this.viewerOf(playerId);
    if (!p || p.socketId !== socketId) return;
    p.connected = false;
    p.socketId = null;
    if (this.connectedMembers().length === 0) this.emptySince = Date.now();
    if (p.isSpectator || this.phase === 'lobby' || this.phase === 'ended') {
      // зритель/лобби: если не вернулся за 30с — выбывает
      p.dcTimer = setTimeout(() => this.guard(() => this.leave(playerId)), 30_000);
    } else {
      // в игре: через 20с за него играет автопилот (ИИ), при возвращении он снова управляет сам
      p.dcTimer = setTimeout(() => this.guard(() => {
        const q = this.players.get(playerId);
        if (!q || q.connected) return;
        q.autopilot = true;
        this.systemMsg(`${q.name} потерял связь — за него мурлычет автопилот 🤖`);
        this.bots.onAutopilot(q);
      }), 20_000);
    }
    this.broadcast();
  }

  /** Игрок или зритель покинул комнату насовсем */
  leave(playerId) {
    const sp = this.spectators.get(playerId);
    const p = this.players.get(playerId);
    if (!p && !sp) return;
    const who = p ?? sp;
    if (who.dcTimer) { clearTimeout(who.dcTimer); who.dcTimer = null; }
    this.manager.forget(playerId);

    if (sp) {
      this.spectators.delete(playerId);
      if (this.narratorId === playerId) this.narratorId = null;
    } else if (this.phase === 'lobby' || this.phase === 'ended') {
      this.players.delete(playerId);
      this.warm?.volunteers.delete(playerId);
      if (this.phase === 'lobby') this.systemMsg(`${p.name} ушёл гулять сам по себе 🚪`);
    } else {
      // посреди партии: на его место встаёт ИИ-кот, чтобы партия не развалилась
      p.isBot = true; p.left = true; p.connected = true; p.socketId = null;
      this.systemMsg(`${p.name} сбежал со стола, и его место занял ИИ-кот 🤖`);
      this.bots.onAutopilot(p);
    }

    const anyHuman = this.humans().some((h) => !h.left) || this.spectators.size > 0;
    if (!anyHuman || this.tutorial) return this.manager.destroy(this.code);
    if (this.hostId === playerId) {
      const next = this.humans().find((h) => !h.left) ?? [...this.spectators.values()][0];
      if (next) this.hostId = next.id;
    }
    if (this.connectedMembers().length === 0) this.emptySince = Date.now();
    this.broadcast();
    this.manager.roomsChanged();
  }

  destroy() {
    this.destroyed = true;
    this.clearTimer();
    this.bots.clear();
    this.stopWarmup();
    for (const p of this.everyone()) if (p.dcTimer) clearTimeout(p.dcTimer);
  }

  // ---------------------------------------------------------------
  // Настройки комнаты (только хозяин, только в лобби)
  // ---------------------------------------------------------------
  updateSettings(requesterId, patch = {}) {
    if (requesterId !== this.hostId) throw new GameError('Настройки меняет только хозяин комнаты');
    if (this.phase !== 'lobby') throw new GameError('Настройки меняются только в лобби');
    if (this.tutorial) throw new GameError('В обучении настройки не нужны');
    this.settings = sanitizeRoomSettings(patch, this.settings);
    this.dur = buildDur(this.settings, false);
    if (patch.isPublic !== undefined) this.isPublic = !!patch.isPublic;
    if (patch.password !== undefined) this.password = cleanPassword(patch.password);
    if (patch.maxPlayers !== undefined) {
      const m = Math.round(Number(patch.maxPlayers));
      if (Number.isFinite(m)) this.maxPlayers = Math.min(MAX_PLAYERS, Math.max(MIN_PLAYERS, this.players.size, m));
    }
    this.broadcast();
    this.manager.roomsChanged();
  }

  // ---------------------------------------------------------------
  // Старт партии
  // ---------------------------------------------------------------
  start(requesterId) {
    if (requesterId !== this.hostId) throw new GameError('Начать партию может только хозяин комнаты');
    if (this.phase !== 'lobby') throw new GameError('Партия уже идёт');
    this.beginGame();
  }

  /** Обучение: человек — Кот-Доктор, остальные — пять ИИ-котов (Дон, детектив и мирные) */
  startTutorial() {
    const human = this.humans()[0];
    while (this.players.size < 6) this.spawnBot();
    const botRoles = shuffle(['godfather', 'detective', 'civilian', 'civilian', 'civilian']);
    const fixed = new Map();
    let i = 0;
    for (const p of this.players.values()) fixed.set(p.id, p.id === human.id ? 'doctor' : botRoles[i++]);
    this.beginGame(fixed);
  }

  /** fixed: необязательная карта id → роль (обучение), иначе роли раздаются по настройкам */
  beginGame(fixed) {
    this.stopWarmup();
    if (this.settings.mode === 'tv' && !this.tutorial) this.makeNarrator();
    // Не хватает игроков — добавляем ИИ-котов до минимума
    while (this.players.size < MIN_PLAYERS) this.spawnBot();

    const roles = fixed ? null : shuffle(buildRoleListCustom(this.players.size, this.settings.roles));
    let i = 0;
    for (const p of this.players.values()) {
      Object.assign(p, {
        role: fixed ? fixed.get(p.id) : roles[i++], alive: true, lover: null, autopilot: false,
        investigations: [], stats: { saves: 0, catches: 0 },
      });
    }
    this.day = 0; this.night = 0; this.winner = null; this.winners = [];
    this.lastHealed = null; this.cupidUsed = false; this.lastMorning = null;
    this.results.clear(); this.claims.clear(); this.duel = null;
    this.votes.clear(); this.skipVotes.clear();
    this.bots.reset();

    this.systemMsg(pick(T.gameStart));
    if (this.narratorId) this.systemMsg(`🎙️ Мурфия-ТВ: партию ведёт ${this.spectators.get(this.narratorId)?.name ?? 'ведущий'}`);
    this.setPhase('reveal', this.dur.reveal, () => this.startNight());
    this.emit({ kind: 'phase', phase: 'reveal', text: 'Раздача ролей' });
    this.broadcast();
    this.manager.roomsChanged();
  }

  /** «Мурфия-ТВ»: хозяин выходит из-за стола и становится ведущим */
  makeNarrator() {
    const host = this.players.get(this.hostId);
    if (!host || host.isBot) return;
    this.players.delete(host.id);
    this.spectators.set(host.id, makeSpectator(host));
    this.narratorId = host.id;
  }

  /** После партии ведущий возвращается за стол (если есть место) */
  unmakeNarrator() {
    const id = this.narratorId;
    if (!id) return;
    this.narratorId = null;
    const sp = this.spectators.get(id);
    if (!sp || this.players.size >= this.maxPlayers) return;
    this.spectators.delete(id);
    const p = makePlayer({ id: sp.id, name: sp.name, avatar: sp.avatar, equipped: { frame: sp.frame }, elo: sp.elo });
    p.socketId = sp.socketId; p.connected = sp.connected; p.dcTimer = sp.dcTimer;
    this.players.set(p.id, p);
  }

  rematch(requesterId) {
    if (requesterId !== this.hostId) throw new GameError('Новую партию начинает хозяин комнаты');
    if (this.phase !== 'ended') throw new GameError('Партия ещё не закончилась');
    if (this.tutorial) throw new GameError('Обучение проходят один раз, мяу');
    for (const [id, p] of this.players) if (p.left) this.players.delete(id);
    this.unmakeNarrator();
    for (const p of this.players.values()) Object.assign(p, { role: null, alive: true, lover: null, investigations: [], autopilot: false });
    this.setPhase('lobby', 0);
    this.winner = null; this.winners = []; this.results.clear(); this.duel = null;
    this.systemMsg('Все вернулись в лобби. Готовы к новой партии? 🐾');
    this.broadcast();
    this.manager.roomsChanged();
  }

  // ---------------------------------------------------------------
  // Ведущий («Мурфия-ТВ»)
  // ---------------------------------------------------------------
  needNarrator(id) {
    if (!this.narratorId || id !== this.narratorId) throw new GameError('Это умеет только ведущий 🎙️');
    if (this.phase === 'lobby' || this.phase === 'ended') throw new GameError('Партия не идёт');
  }

  /** «Дальше»: ведущий не ждёт таймер и сразу переходит к следующему шагу */
  hostNext(id) {
    this.needNarrator(id);
    const cb = this.pendingCb;
    if (!cb) throw new GameError('Сейчас нечего пропускать');
    this.clearTimer();
    this.guard(cb);
  }

  hostAnnounce(id, rawText) {
    this.needNarrator(id);
    const text = cleanText(rawText);
    if (!text) throw new GameError('Ведущему нечего сказать?');
    this.pushChat({ channel: 'system', text: `🎙️ ${text}`, narrator: true });
  }

  hostPhrase(id) {
    this.needNarrator(id);
    this.pushChat({ channel: 'system', text: `🎙️ ${pick(T.narratorPhrases)}`, narrator: true });
  }

  // ---------------------------------------------------------------
  // Ночь
  // ---------------------------------------------------------------
  startNight() {
    this.night += 1;
    this.nightState = freshNight();
    this.stepIdx = -1;
    this.duel = null;
    this.setPhase('night', 0);
    this.systemMsg(T.nightStart(this.night));
    this.emit({ kind: 'phase', phase: 'night', text: T.nightStart(this.night) });
    this.nextNightStep();
  }

  actorsFor(step) {
    const roles = STEP_ROLES[step];
    return this.alive().filter((p) => roles.includes(p.role) && (step !== 'cupid' || !this.cupidUsed));
  }

  nextNightStep() {
    this.clearTimer();
    this.bots.clear();
    this.stepIdx += 1;
    if (this.stepIdx >= STEPS.length) return this.resolveNight();
    const step = STEPS[this.stepIdx];
    if (step === 'cupid' && this.night > 1) return this.nextNightStep(); // Купидон работает только в 1-ю ночь

    this.step = step;
    this.stepStartedAt = Date.now();
    const actors = this.actorsFor(step);
    this.stepActive = actors.length > 0;
    if (this.stepActive) {
      this.schedule(this.dur.steps[step], () => this.nextNightStep());
      for (const a of actors) if (!this.isAuto(a)) this.systemMsg(T.yourTurn[step], { to: a.id });
      this.bots.onNightStep(step, actors);
    } else {
      // Роли нет в партии или она мертва — выдерживаем паузу, чтобы не выдать состав стола
      this.schedule(this.dur.fakeStep, () => this.nextNightStep());
    }
    this.broadcast();
  }

  /** Допустимые цели ночного действия игрока */
  targetsFor(p) {
    const alive = this.alive();
    switch (p.role) {
      case 'cupid': return alive.map((x) => x.id);
      case 'mafia':
      case 'godfather': return alive.filter((x) => !isMafia(x.role)).map((x) => x.id);
      case 'maniac': return alive.filter((x) => x.id !== p.id).map((x) => x.id);
      case 'doctor': return alive.filter((x) => x.id !== this.lastHealed).map((x) => x.id);
      case 'detective': {
        const seen = new Set(p.investigations.map((i) => i.id));
        const others = alive.filter((x) => x.id !== p.id);
        const fresh = others.filter((x) => !seen.has(x.id));
        return (fresh.length ? fresh : others).map((x) => x.id);
      }
      default: return [];
    }
  }

  /** Ночное действие. Возвращает { result? } (результат проверки детектива) */
  nightAction(playerId, { targetId, targetId2 } = {}) {
    const p = this.need(playerId);
    if (this.phase !== 'night' || !this.stepActive) throw new GameError('Сейчас не время для ночных дел 🌙');
    if (!p.alive) throw new GameError('Призраки не действуют');
    if (!STEP_ROLES[this.step].includes(p.role)) throw new GameError('Сейчас просыпается не твоя роль');
    const ns = this.nightState;
    const mafiaMember = isMafia(p.role);
    if (!mafiaMember && ns.acted.has(p.id)) throw new GameError('Ты уже сделал выбор этой ночью');

    const allowed = this.targetsFor(p);
    if (!allowed.includes(targetId)) throw new GameError('Этого кота выбрать нельзя');
    let result;

    switch (p.role) {
      case 'cupid': {
        if (!targetId2 || targetId2 === targetId || !allowed.includes(targetId2)) {
          throw new GameError('Выбери двух разных котов');
        }
        const a = this.get(targetId); const b = this.get(targetId2);
        a.lover = b.id; b.lover = a.id;
        ns.cupid = [a.id, b.id];
        this.cupidUsed = true;
        this.systemMsg(T.fill(T.love, { name: b.name }), { to: a.id });
        this.systemMsg(T.fill(T.love, { name: a.name }), { to: b.id });
        this.systemMsg(T.fill(T.loveCupid, { a: a.name, b: b.name }), { to: p.id });
        this.sendEventTo(a, { kind: 'love', withId: b.id });
        this.sendEventTo(b, { kind: 'love', withId: a.id });
        break;
      }
      case 'mafia':
      case 'godfather':
        ns.mafia.set(p.id, targetId);
        break;
      case 'maniac':
        ns.maniac = targetId;
        break;
      case 'doctor':
        ns.doctor = targetId;
        break;
      case 'detective': {
        const t = this.get(targetId);
        // Дон Кото и Маньяк для детектива «мирные»
        result = t.role === 'mafia' ? 'mafia' : 'civilian';
        ns.detective = targetId;
        p.investigations.push({ id: t.id, result });
        if (result === 'mafia') p.stats.catches += 1;
        this.systemMsg(T.fill(result === 'mafia' ? T.detectiveBad : T.detectiveGood, { name: t.name }), { to: p.id });
        this.sendEventTo(p, { kind: 'detective', targetId: t.id, result });
        break;
      }
      default:
        throw new GameError('У твоей роли нет ночных действий');
    }

    ns.acted.add(p.id);
    // Все действующие сделали выбор — не ждём таймер
    const actors = this.actorsFor(this.step);
    if (actors.every((a) => ns.acted.has(a.id))) {
      this.finishSoon(() => this.nextNightStep(), this.stepStartedAt + this.ms(this.dur.fakeStep));
    }
    this.broadcast();
    return { result };
  }

  /** Итоговая цель мафии: большинство голосов, при равенстве решает Дон */
  mafiaTarget() {
    const votes = [...this.nightState.mafia.entries()]
      .filter(([voter]) => this.get(voter)?.alive);
    if (!votes.length) return null;
    const count = new Map();
    for (const [, t] of votes) count.set(t, (count.get(t) || 0) + 1);
    const max = Math.max(...count.values());
    const tied = [...count.entries()].filter(([, c]) => c === max).map(([t]) => t);
    if (tied.length === 1) return tied[0];
    const don = votes.find(([voter]) => this.get(voter).role === 'godfather');
    if (don && tied.includes(don[1])) return don[1];
    return tied[0];
  }

  deathInfo(p, cause) {
    return { id: p.id, name: p.name, avatar: p.avatar, role: p.role, cause };
  }

  killPlayer(id, cause, deaths) {
    const p = this.players.get(id);
    if (!p || !p.alive) return;
    p.alive = false;
    deaths.push(this.deathInfo(p, cause));
    if (p.lover) {
      const l = this.players.get(p.lover);
      if (l?.alive) this.killPlayer(l.id, 'love', deaths);
    }
  }

  resolveNight() {
    const ns = this.nightState;
    const mafiaT = this.mafiaTarget();
    const attacked = new Set([mafiaT, ns.maniac].filter(Boolean));
    const healed = ns.doctor;
    this.lastHealed = healed;

    let saved = false;
    const deaths = [];
    for (const t of attacked) {
      if (t === healed) {
        saved = true;
        const doc = this.alive().find((p) => p.role === 'doctor');
        if (doc) doc.stats.saves += 1;
      } else {
        this.killPlayer(t, 'night', deaths);
      }
    }
    this.lastMorning = { deaths: deaths.length, saved };

    this.setPhase('morning', this.dur.morning, () => this.afterMorning());
    if (!deaths.length) this.systemMsg(pick(T.morningPeace));
    for (const d of deaths) {
      this.systemMsg(d.cause === 'love' ? T.fill(T.morningLove, d) : T.fill(pick(T.morningDeath), d));
      this.systemMsg(`${d.name} был(а) ${ROLE_META[d.role].emoji} ${ROLE_META[d.role].name}`);
    }
    if (saved) this.systemMsg(T.morningSaved);
    this.bots.observeDeaths(deaths);
    this.emit({ kind: 'morning', deaths, saved });
    this.broadcast();
  }

  afterMorning() {
    const w = this.checkWin();
    if (w) return this.endGame(w);
    this.startDay();
  }

  // ---------------------------------------------------------------
  // День и голосование
  // ---------------------------------------------------------------
  startDay() {
    this.day += 1;
    this.skipVotes.clear();
    this.setPhase('day', this.dur.day, () => this.startVote());
    this.systemMsg(pick(T.dayStart));
    this.emit({ kind: 'phase', phase: 'day', text: pick(T.dayStart) });
    this.bots.onDay();
    this.broadcast();
  }

  /** Большинство живых людей хочет закончить обсуждение */
  skipDay(playerId) {
    const p = this.need(playerId);
    if (this.phase !== 'day') throw new GameError('Обсуждение сейчас не идёт');
    if (!p.alive) throw new GameError('Призраки не голосуют');
    this.skipVotes.add(p.id);
    const humansAlive = this.alive().filter((x) => !this.isAuto(x));
    if (humansAlive.length && this.skipVotes.size >= Math.ceil(humansAlive.length / 2 + 0.01)) {
      this.finishSoon(() => this.startVote());
    }
    this.broadcast();
  }

  startVote() {
    this.votes.clear();
    this.setPhase('vote', this.dur.vote, () => this.endVote());
    this.systemMsg(pick(T.voteStart));
    this.emit({ kind: 'phase', phase: 'vote', text: pick(T.voteStart) });
    this.bots.onVote();
    this.broadcast();
  }

  vote(playerId, targetId) {
    const p = this.need(playerId);
    if (this.phase !== 'vote') throw new GameError('Сейчас не время голосовать 🐾');
    if (!p.alive) throw new GameError('Призраки не голосуют');
    if (targetId !== null) {
      const t = this.players.get(targetId);
      if (!t || !t.alive) throw new GameError('Этого кота нет среди живых');
      if (t.id === p.id) throw new GameError('За себя голосовать нельзя, хитрец 😼');
    }
    this.votes.set(p.id, targetId);
    if (this.alive().every((a) => this.votes.has(a.id))) this.finishSoon(() => this.endVote());
    this.broadcast();
  }

  /** Подсчёт голосов: id → число */
  tally() {
    const m = {};
    for (const t of this.votes.values()) if (t) m[t] = (m[t] || 0) + 1;
    return m;
  }

  endVote() {
    const tally = this.tally();
    const entries = Object.entries(tally);
    const max = entries.length ? Math.max(...entries.map(([, c]) => c)) : 0;
    const top = entries.filter(([, c]) => c === max).map(([id]) => id);
    const snapshot = new Map(this.votes);
    // Ничья между 2–3 лидерами: по желанию хозяина решает дуэль КНБ
    if (max > 0 && top.length >= 2 && top.length <= 3 && this.settings.rpsTiebreak) {
      return this.startDuel(top, tally, snapshot);
    }
    this.finishVote(max > 0 && top.length === 1 ? top[0] : null, tally, snapshot);
  }

  /** Изгнание (или «никого»): общий финал и для обычного голосования, и для дуэли */
  finishVote(executedId, tally, snapshot) {
    this.setPhase('execution', this.dur.execution, () => this.afterExecution(executedId, snapshot));
    if (executedId) {
      const p = this.get(executedId);
      const info = this.deathInfo(p, 'exile');
      this.systemMsg(T.fill(T.exile, { name: p.name, role: ROLE_META[p.role].name, emoji: ROLE_META[p.role].emoji }));
      this.emit({ kind: 'execution', player: info, votes: tally });
    } else {
      this.systemMsg(pick(T.noExile));
      this.emit({ kind: 'execution', player: null, votes: tally });
    }
    this.broadcast();
  }

  afterExecution(executedId, snapshot) {
    const deaths = [];
    if (executedId) {
      this.killPlayer(executedId, 'exile', deaths);
      for (const d of deaths.slice(1)) this.systemMsg(T.fill(T.morningLove, d));
      this.bots.observeExecution(deaths[0], snapshot);
    }
    if (this.tutorial) return this.endTutorial();
    const w = this.checkWin();
    if (w) return this.endGame(w);
    this.startNight();
  }

  // ---------------------------------------------------------------
  // Победа, рейтинг, награды
  // ---------------------------------------------------------------
  checkWin() {
    const alive = this.alive();
    if (alive.length === 0) return 'draw';
    const maf = alive.filter((p) => isMafia(p.role)).length;
    const man = alive.filter((p) => p.role === 'maniac').length;
    if (alive.length === 1 && man === 1) return 'maniac';
    if (maf === 0 && man === 0) return 'town';
    if (maf > 0 && maf >= alive.length - maf) return 'mafia';
    return null;
  }

  endGame(winner) {
    this.clearTimer();
    this.bots.clear();
    this.setPhase('ended', 0);
    this.winner = winner;
    this.winners = [...this.players.values()].filter((p) => teamOf(p.role) === winner).map((p) => p.id);
    this.systemMsg(T.win[winner]);
    this.emit({ kind: 'gameover', winner });
    this.recordResults(winner);
    this.broadcast();
    this.manager.roomsChanged();
  }

  /** Статистика, рейтинг ELO, мяу-коины и достижения — только для людей, доигравших до конца */
  recordResults(winner) {
    const store = this.manager.store;
    const everyone = [...this.players.values()];
    const participants = everyone.map((p) => ({
      id: p.id, team: teamOf(p.role), elo: p.isBot ? null : p.elo, human: !p.isBot && !p.left,
    }));
    const deltas = computeElo(participants, winner);
    for (const p of everyone) {
      if (p.isBot || p.left) continue;
      try {
        const won = this.winners.includes(p.id);
        const { profile, unlocked, eloDelta } = store.recordGame(p.id, {
          role: p.role, won, saves: p.stats.saves, catches: p.stats.catches,
          eloDelta: deltas.get(p.id) ?? 0, coins: coinsFor(won),
        });
        p.elo = profile.elo;
        this.results.set(p.id, { eloDelta, elo: profile.elo, coins: coinsFor(won) });
        this.sendEventRaw(p, 'profile:update', profile, unlocked);
      } catch (err) {
        console.error('Не удалось сохранить статистику', err);
      }
    }
  }

  /** Обучение закончилось: награда выдаётся один раз */
  endTutorial() {
    this.clearTimer();
    this.bots.clear();
    this.setPhase('ended', 0);
    this.winner = null;
    this.winners = [];
    const human = this.humans()[0];
    if (human) {
      try {
        const { profile, reward, unlocked } = this.manager.store.finishTutorial(human.id);
        this.tutorialReward = reward;
        this.sendEventRaw(human, 'profile:update', profile, unlocked);
      } catch (err) {
        console.error('Не удалось выдать награду за обучение', err);
      }
    }
    this.systemMsg('🎓 Обучение пройдено! Теперь ты знаешь, как выжить в Мурграде.');
    this.broadcast();
  }

  // ---------------------------------------------------------------
  // Чат, упоминания, реакции
  // ---------------------------------------------------------------
  canSee(p, m) {
    if (p.isSpectator) {
      if (m.channel === 'system') return !m.to || m.to === p.id;
      if (p.id === this.narratorId) return true;        // ведущий слышит все каналы
      return m.channel === 'day' || m.channel === 'ghost';
    }
    switch (m.channel) {
      case 'system': return !m.to || m.to === p.id;
      case 'day': return true;
      case 'mafia': return isMafia(p.role);
      case 'ghost': return !p.alive;
      default: return false;
    }
  }

  pushChat(msg) {
    const m = { id: ++this.chatSeq, ts: Date.now(), ...msg };
    this.chatLog.push(m);
    if (this.chatLog.length > 300) this.chatLog.shift();
    for (const p of this.everyone()) if (this.canSee(p, m)) this.sendEventRaw(p, 'chat:message', m);
    return m;
  }

  systemMsg(text, extra = {}) {
    return this.pushChat({ channel: 'system', text, ...extra });
  }

  /** Кого из тех, кто увидит сообщение, упомянули через @имя */
  findMentions(text, authorId, channel) {
    const low = text.toLowerCase();
    const out = [];
    for (const m of this.everyone()) {
      if (m.isBot || m.id === authorId || !m.name) continue;
      if (!this.canSee(m, { channel })) continue;
      if (low.includes(`@${m.name.toLowerCase()}`)) out.push(m.id);
    }
    return out;
  }

  /** Сообщение игрока. Канал определяется фазой и ролью */
  chat(playerId, rawText, stickerId = null) {
    const p = this.viewerOf(playerId);
    if (!p) throw new GameError('Тебя нет в этой комнате');
    const sticker = stickerId ? STICKERS.find((x) => x.id === stickerId) : null;
    if (stickerId && !sticker) throw new GameError('Такого стикера нет');
    const text = sticker ? `🖼️ ${sticker.name}` : cleanText(rawText);
    if (!text) throw new GameError('Пустое мяу не засчитано');
    const now = Date.now();
    if (now - p.lastChat < this.ms(0.5)) throw new GameError('Не так быстро, котик 🐾');

    let channel;
    if (p.isSpectator) {
      channel = this.phase === 'lobby' || this.phase === 'ended' ? 'day' : 'ghost';
    } else {
      switch (this.phase) {
        case 'lobby':
        case 'ended':
          channel = 'day'; break;
        case 'day':
        case 'vote':
        case 'morning':
        case 'duel':
          channel = p.alive ? 'day' : 'ghost'; break;
        case 'night':
          if (!p.alive) channel = 'ghost';
          else if (isMafia(p.role)) channel = 'mafia';
          else throw new GameError('Ночью коты спят 😴');
          break;
        default:
          if (!p.alive) channel = 'ghost';
          else throw new GameError('Сейчас не время болтать');
      }
    }
    p.lastChat = now;
    const words = text.toLowerCase().split(/\s+/);
    const meow = !sticker && words.every((w) => MEOW_RE.test(w));
    const mentions = sticker ? [] : this.findMentions(text, p.id, channel);
    return this.pushChat({
      channel, text, meow, from: { id: p.id, name: p.name, avatar: p.avatar },
      ...(sticker ? { sticker: sticker.id } : {}),
      ...(mentions.length ? { mentions } : {}),
    });
  }

  /** Эмодзи-реакция на реплику: повторный клик снимает её */
  react(playerId, msgId, emoji) {
    const p = this.viewerOf(playerId);
    if (!p) throw new GameError('Тебя нет в этой комнате');
    if (!REACTIONS.includes(emoji)) throw new GameError('Такой реакции нет');
    const m = this.chatLog.find((x) => x.id === msgId);
    if (!m || m.channel === 'system' || !this.canSee(p, m)) throw new GameError('Это сообщение не найдено');
    m.reactions ??= {};
    const list = (m.reactions[emoji] ??= []);
    const i = list.indexOf(p.id);
    if (i >= 0) list.splice(i, 1); else list.push(p.id);
    if (!list.length) delete m.reactions[emoji];
    for (const v of this.everyone()) if (this.canSee(v, m)) this.sendEventRaw(v, 'chat:reaction', { id: m.id, reactions: m.reactions });
  }

  // ---------------------------------------------------------------
  // Отправка состояния клиентам
  // ---------------------------------------------------------------
  get hub() { return this.manager.hub; }

  sendEventRaw(p, event, ...args) {
    if (p.isBot || !p.connected || !p.socketId) return;
    this.hub.emit(p.socketId, event, ...args);
  }

  sendEventTo(p, e) { this.sendEventRaw(p, 'game:event', e); }

  /** Игровое событие всем */
  emit(e) { for (const p of this.everyone()) this.sendEventTo(p, e); }

  sendState(p) { this.sendEventRaw(p, 'game:state', this.view(p.id)); }

  broadcast() {
    if (this.destroyed) return;
    for (const p of this.everyone()) this.sendState(p);
  }

  /** Подсказка обучения: какой шаг сейчас показать новичку */
  tutorialStep(me) {
    switch (this.phase) {
      case 'reveal': return 'reveal';
      case 'night': return me?.alive && this.step === 'doctor' && this.stepActive && !this.nightState.acted.has(me.id) ? 'night_act' : 'night_wait';
      case 'morning': return 'morning';
      case 'day': return 'day';
      case 'vote': return 'vote';
      case 'duel': return 'duel';
      case 'execution': return 'exile';
      case 'ended': return 'done';
      default: return 'reveal';
    }
  }

  /** Персональное представление комнаты: что именно видит этот игрок */
  view(viewerId) {
    const me = this.players.get(viewerId);
    const spec = this.spectators.get(viewerId);
    const isNarr = !!spec && viewerId === this.narratorId;
    const showAll = this.phase === 'ended';
    const meMafia = !!me && isMafia(me.role);
    const votePhase = this.phase === 'vote' || this.phase === 'execution';
    const tally = this.tally();

    const players = [...this.players.values()].map((p) => {
      const revealRole = this.phase !== 'lobby' && (showAll || isNarr || p.id === viewerId || (meMafia && isMafia(p.role)) || !p.alive);
      return {
        id: p.id, name: p.name, avatar: p.avatar, frame: p.frame, alive: p.alive,
        connected: p.isBot || p.connected, isBot: p.isBot, isHost: p.id === this.hostId,
        ...(p.elo != null ? { elo: p.elo } : {}),
        ...(revealRole && p.role ? { role: p.role } : {}),
        votes: votePhase ? tally[p.id] || 0 : 0,
        ...(votePhase && this.votes.has(p.id) ? { votedFor: this.votes.get(p.id) } : {}),
      };
    });

    const acting = !!me && this.phase === 'night' && this.stepActive && me.alive && STEP_ROLES[this.step]?.includes(me.role);
    const acted = !!me && this.nightState.acted.has(me.id);
    const canAct = acting && (isMafia(me.role) || !acted);
    const mafiaVotes = {};
    if (meMafia) for (const [v, t] of this.nightState.mafia) mafiaVotes[v] = t;

    const narr = this.narratorId ? this.spectators.get(this.narratorId) : null;
    const ns = this.nightState;
    const god = isNarr
      ? {
        mafiaVotes: Object.fromEntries(ns.mafia),
        maniac: ns.maniac, doctor: ns.doctor, detective: ns.detective,
        lovers: [...this.players.values()].filter((p) => p.lover && p.id < p.lover).map((p) => [p.id, p.lover]),
      }
      : null;

    return {
      kind: 'game',
      code: this.code,
      phase: this.phase,
      day: this.day,
      night: this.night,
      step: this.phase === 'night' ? this.step : null,
      stepActive: this.stepActive,
      nightHint: this.phase === 'night' && this.step ? T.hints[this.step] : null,
      phaseEndsAt: this.phaseEndsAt,
      serverNow: Date.now(),
      maxPlayers: this.maxPlayers,
      isPublic: this.isPublic,
      settings: { ...this.settings, roles: { ...this.settings.roles }, hasPassword: !!this.password },
      hostId: this.hostId,
      narrator: narr ? { id: narr.id, name: narr.name, avatar: narr.avatar, frame: narr.frame } : null,
      spectators: [...this.spectators.values()]
        .filter((s) => s.id !== this.narratorId)
        .map((s) => ({ id: s.id, name: s.name, avatar: s.avatar, frame: s.frame })),
      players,
      me: {
        id: viewerId,
        role: me?.role ?? null,
        team: me?.role ? teamOf(me.role) : null,
        alive: me?.alive ?? false,
        mates: meMafia ? [...this.players.values()].filter((p) => isMafia(p.role) && p.id !== viewerId).map((p) => p.id) : [],
        lover: me?.lover ?? null,
        canAct,
        acted,
        actionKind: canAct ? (me.role === 'cupid' ? 'pick2' : 'pick') : null,
        targets: canAct ? this.targetsFor(me) : [],
        mafiaVotes,
        investigations: me?.investigations ?? [],
        myVote: this.phase === 'vote' && me ? (this.votes.has(me.id) ? this.votes.get(me.id) : undefined) : undefined,
        skippedDay: !!me && this.skipVotes.has(me.id),
        spectator: !!spec,
        narrator: isNarr,
      },
      winner: this.winner,
      winners: this.winners,
      duel: this.duelView(viewerId),
      warmup: this.warmupView(viewerId),
      tutorial: this.tutorial
        ? { step: this.tutorialStep(me), saved: this.lastMorning ? this.lastMorning.saved : null, reward: this.tutorialReward ?? 0 }
        : null,
      god,
      result: this.results.get(viewerId) ?? null,
    };
  }

  summary() {
    const host = this.viewerOf(this.hostId);
    return {
      kind: 'game',
      code: this.code, hostName: host?.name ?? '—', hostAvatar: host?.avatar ?? DEFAULT_AVATAR,
      players: this.players.size, maxPlayers: this.maxPlayers,
      hasPassword: !!this.password, mode: this.settings.mode, running: this.phase !== 'lobby',
    };
  }
}

Object.assign(Room.prototype, rpsMixin);

// =================================================================
// Менеджер комнат
// =================================================================
export class RoomManager {
  /**
   * @param {{ store: any, hub: { emit: Function, roomsChanged?: Function }, speed?: number }} opts
   */
  constructor({ store, hub, speed = SPEED }) {
    this.store = store;
    this.hub = hub;
    this.speed = speed;
    this.rooms = new Map();       // код → Room | TourneyRoom
    this.playerRoom = new Map();  // id игрока → код комнаты
    this.sockets = new Map();     // id профиля → актуальный сокет (для личных уведомлений)
    // Раз в 15с убираем комнаты, где давно нет живых людей
    this.cleaner = setInterval(() => {
      for (const room of this.rooms.values()) {
        if (room.emptySince && Date.now() - room.emptySince > 60_000) this.destroy(room.code);
      }
    }, 15_000);
    this.cleaner.unref?.();
  }

  roomsChanged() { this.hub.roomsChanged?.(); }
  roomOf(playerId) { return this.rooms.get(this.playerRoom.get(playerId)); }
  forget(playerId) { this.playerRoom.delete(playerId); }

  /** Отправить игроку свежий профиль (монеты, рейтинг), где бы он ни был */
  pushProfile(playerId, unlocked = []) {
    const sid = this.sockets.get(playerId);
    const profile = this.store.get(playerId);
    if (sid && profile) this.hub.emit(sid, 'profile:update', profile, unlocked);
  }

  freeCode() {
    let code;
    do { code = genCode(); } while (this.rooms.has(code));
    return code;
  }

  create(profile, { maxPlayers, isPublic, password = '', mode = 'classic' } = {}) {
    if (this.playerRoom.has(profile.id)) throw new GameError('Ты уже сидишь в комнате. Сначала выйди из неё');
    const code = this.freeCode();
    const room = new Room(this, {
      code, hostId: profile.id, maxPlayers, isPublic, password, speed: this.speed, settings: { mode },
    });
    this.rooms.set(code, room);
    room.addHuman(profile);
    this.playerRoom.set(profile.id, code);
    this.roomsChanged();
    return room;
  }

  /** Обучение: закрытая комната на одного человека и пять ботов, партия стартует сразу */
  createTutorial(profile) {
    if (this.playerRoom.has(profile.id)) throw new GameError('Ты уже сидишь в комнате. Сначала выйди из неё');
    const code = this.freeCode();
    const room = new Room(this, { code, hostId: profile.id, maxPlayers: 6, isPublic: false, speed: this.speed, tutorial: true });
    this.rooms.set(code, room);
    room.addHuman(profile);
    this.playerRoom.set(profile.id, code);
    return room;
  }

  createTourney(profile, opts) {
    if (this.playerRoom.has(profile.id)) throw new GameError('Ты уже сидишь в комнате. Сначала выйди из неё');
    const code = this.freeCode();
    const room = new TourneyRoom(this, { code, hostId: profile.id, speed: this.speed, ...opts });
    this.rooms.set(code, room);
    room.addHuman(profile);
    this.playerRoom.set(profile.id, code);
    this.roomsChanged();
    return room;
  }

  /** Войти в комнату. spectate или идущая партия → зритель. Возвращает комнату */
  join(profile, rawCode, { password = '', spectate = false } = {}) {
    const code = String(rawCode ?? '').trim().toUpperCase();
    const existing = this.playerRoom.get(profile.id);
    if (existing && existing !== code) throw new GameError('Ты уже сидишь в другой комнате. Сначала выйди из неё');
    const room = this.rooms.get(code);
    if (!room) throw new GameError('Комнаты с таким кодом нет 🙀');
    if (!existing) {
      if (room.password && String(password ?? '').trim() !== room.password) {
        throw new GameError(password ? 'Неверный пароль 🔒' : 'Эта комната закрыта паролем 🔒');
      }
      if (spectate || room.phase !== 'lobby') room.addSpectator(profile);
      else room.addHuman(profile);
      this.playerRoom.set(profile.id, code);
      this.roomsChanged();
    }
    return room;
  }

  /** Быстрая игра: первая открытая комната с местом, иначе новая открытая */
  quick(profile) {
    if (this.playerRoom.has(profile.id)) throw new GameError('Ты уже сидишь в комнате. Сначала выйди из неё');
    const open = [...this.rooms.values()].find(
      (r) => r instanceof Room && r.isPublic && !r.password && !r.tutorial && r.phase === 'lobby' && r.players.size < r.maxPlayers,
    );
    if (open) return this.join(profile, open.code);
    return this.create(profile, { maxPlayers: 8, isPublic: true });
  }

  destroy(code) {
    const room = this.rooms.get(code);
    if (!room) return;
    room.destroy();
    this.hub.roomClosed?.(code);
    for (const p of room.everyone()) {
      if (this.playerRoom.get(p.id) === code) this.playerRoom.delete(p.id);
      if (!p.isBot && p.socketId) this.hub.emit(p.socketId, 'room:closed', 'Комната закрыта');
    }
    this.rooms.delete(code);
    this.roomsChanged();
  }

  /** Публичные комнаты: в лобби с местами и идущие (в них можно смотреть) */
  list() {
    return [...this.rooms.values()]
      .filter((r) => r.isPublic && !r.tutorial && r.phase !== 'ended' && (r.phase !== 'lobby' || r.players.size < r.maxPlayers))
      .map((r) => r.summary());
  }

  shutdown() {
    clearInterval(this.cleaner);
    for (const code of [...this.rooms.keys()]) this.destroy(code);
  }
}

export { TEAM_META };
