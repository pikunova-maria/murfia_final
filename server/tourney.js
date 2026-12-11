// ============================================================
// КНБ-турнир: сетка на 4 или 8 котов, каждый матч — до двух побед (best-of-3).
// Все матчи раунда играются одновременно, общий таймер на бросок.
// Выбывшие и зрители смотрят и могут ставить мяу-коины на чужие матчи.
// Комната совместима с RoomManager (тот же набор методов, что у Room).
// ============================================================
import { randomUUID } from 'node:crypto';
import {
  BOT_NAMES, DEFAULT_AVATAR, DEFAULT_FRAME, FREE_AVATAR_IDS, REACTIONS, STICKERS, ROOM_LIMITS, TOURNEY,
} from '../shared/constants.js';
import { DUR, SPEED } from './config.js';
import { GameError } from './errors.js';
import { BetBook, duel as rpsDuel, isMove, randomMove } from './rps.js';
import T, { pick } from './texts.js';

const rand = (min, max) => min + Math.random() * (max - min);
const shuffled = (arr) => {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
};
const cleanText = (t) => String(t ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 200);
const cleanPassword = (p) => String(p ?? '').replace(/[\u0000-\u001f]/g, '').trim().slice(0, ROOM_LIMITS.passwordLen);

const WINS_NEEDED = 2;

function makeP(profile, isBot = false) {
  return {
    id: profile.id, name: profile.name, avatar: profile.avatar, frame: profile.equipped?.frame ?? DEFAULT_FRAME,
    isBot, left: false, eliminated: false, matchesWon: 0,
    socketId: null, connected: isBot, dcTimer: null, lastChat: 0,
  };
}

function makeWatcher(profile) {
  return {
    id: profile.id, name: profile.name, avatar: profile.avatar, frame: profile.equipped?.frame ?? DEFAULT_FRAME,
    isSpectator: true, isBot: false, socketId: null, connected: false, dcTimer: null, lastChat: 0,
  };
}

export class TourneyRoom {
  constructor(manager, opts) {
    const { code, hostId, size = 8, fee = 0, isPublic = true, password = '', speed = SPEED } = opts;
    this.manager = manager;
    this.code = code;
    this.hostId = hostId;
    this.size = TOURNEY.sizes.includes(Number(size)) ? Number(size) : 8;
    this.fee = TOURNEY.fees.includes(Number(fee)) ? Number(fee) : 0;
    this.maxPlayers = this.size;
    this.isPublic = !!isPublic;
    this.password = cleanPassword(password);
    this.speed = speed;
    this.tutorial = false;
    this.isTourney = true;

    this.players = new Map();
    this.spectators = new Map();
    this.phase = 'lobby';
    this.round = 0;
    this.stage = 'idle';
    this.endsAt = null;
    this.timer = null;
    this.botTimers = new Set();
    this.matches = [];
    this.moves = new Map();
    this.championId = null;
    this.payouts = new Map();
    this.paid = new Set();
    this.bets = new BetBook(manager.store);
    this.chatLog = [];
    this.chatSeq = 0;
    this.emptySince = null;
    this.destroyed = false;
  }

  // ---------------- вспомогательное ----------------
  ms(sec) { return (sec * 1000) / this.speed; }
  get rounds() { return Math.log2(this.size); }
  get prize() { return this.fee > 0 ? this.fee * this.size : TOURNEY.freePrize[this.size]; }
  everyone() { return [...this.players.values(), ...this.spectators.values()]; }
  viewerOf(id) { return this.players.get(id) ?? this.spectators.get(id); }
  connectedMembers() { return this.everyone().filter((m) => !m.isBot && m.connected); }
  humans() { return [...this.players.values()].filter((p) => !p.isBot); }
  get hub() { return this.manager.hub; }
  guard(fn) { try { fn(); } catch (err) { console.error(`[турнир ${this.code}]`, err); } }
  isAuto(p) { return !p || p.isBot || !p.connected; }

  roundName(r = this.round) {
    const left = this.rounds - r;
    if (left === 0) return 'Финал';
    if (left === 1) return 'Полуфинал';
    return 'Четвертьфинал';
  }

  clearTimers() {
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
    for (const t of this.botTimers) clearTimeout(t);
    this.botTimers.clear();
  }

  at(sec, cb) {
    if (this.timer) clearTimeout(this.timer);
    this.endsAt = Date.now() + this.ms(sec);
    this.timer = setTimeout(() => { this.timer = null; if (!this.destroyed) this.guard(cb); }, this.ms(sec));
  }

  botLater(sec, fn) {
    const t = setTimeout(() => { this.botTimers.delete(t); if (!this.destroyed) this.guard(fn); }, this.ms(sec));
    this.botTimers.add(t);
  }

  // ---------------- вход и выход ----------------
  addHuman(profile) {
    if (this.phase !== 'lobby') throw new GameError('Турнир уже идёт: можно зайти зрителем 👀');
    if (this.players.size >= this.size) throw new GameError('В турнире нет мест: сетка заполнена');
    if (this.fee > 0) {
      this.manager.store.addCoins(profile.id, -this.fee); // бросит GameError, если монет не хватает
      this.paid.add(profile.id);
      this.manager.pushProfile(profile.id);
    }
    const p = makeP(profile);
    this.players.set(p.id, p);
    this.systemMsg(`${p.name} записался в турнир 🐾`);
    return p;
  }

  addSpectator(profile) {
    const sp = makeWatcher(profile);
    this.spectators.set(sp.id, sp);
    this.systemMsg(`${sp.name} смотрит турнир 👀`);
    return sp;
  }

  addBot(requesterId) {
    if (requesterId !== this.hostId) throw new GameError('Ботов добавляет только хозяин турнира');
    if (this.phase !== 'lobby') throw new GameError('Ботов можно позвать только до старта');
    if (this.players.size >= this.size) throw new GameError('Сетка заполнена');
    this.spawnBot();
    this.broadcast();
    this.manager.roomsChanged();
  }

  spawnBot() {
    const used = new Set([...this.players.values()].map((p) => p.name));
    const free = BOT_NAMES.filter((n) => !used.has(n));
    const usedAv = new Set([...this.players.values()].map((p) => p.avatar));
    const freeAv = FREE_AVATAR_IDS.filter((x) => !usedAv.has(x));
    const bot = makeP({
      id: `bot_${randomUUID().slice(0, 6)}`,
      name: free.length ? pick(free) : `Кот-${Math.floor(Math.random() * 900 + 100)}`,
      avatar: pick(freeAv.length ? freeAv : FREE_AVATAR_IDS),
    }, true);
    this.players.set(bot.id, bot);
    return bot;
  }

  kickBot(requesterId, botId) {
    if (requesterId !== this.hostId) throw new GameError('Только хозяин может выгнать бота');
    if (this.phase !== 'lobby') throw new GameError('Нельзя посреди турнира');
    const b = this.players.get(botId);
    if (!b || !b.isBot) throw new GameError('Такого бота нет');
    this.players.delete(botId);
    this.broadcast();
    this.manager.roomsChanged();
  }

  connect(playerId, socketId) {
    const p = this.viewerOf(playerId);
    if (!p) throw new GameError('Тебя нет в этом турнире');
    if (p.dcTimer) { clearTimeout(p.dcTimer); p.dcTimer = null; }
    p.socketId = socketId;
    p.connected = true;
    this.emptySince = null;
    this.hub.emit(socketId, 'chat:history', this.chatLog);
    this.sendState(p);
  }

  disconnect(playerId, socketId) {
    const p = this.viewerOf(playerId);
    if (!p || p.socketId !== socketId) return;
    p.connected = false;
    p.socketId = null;
    if (this.connectedMembers().length === 0) this.emptySince = Date.now();
    if (p.isSpectator || this.phase === 'lobby' || this.phase === 'ended') {
      p.dcTimer = setTimeout(() => this.guard(() => this.leave(playerId)), 30_000);
    }
    this.broadcast();
  }

  leave(playerId) {
    const sp = this.spectators.get(playerId);
    const p = this.players.get(playerId);
    if (!p && !sp) return;
    const who = p ?? sp;
    if (who.dcTimer) { clearTimeout(who.dcTimer); who.dcTimer = null; }
    this.manager.forget(playerId);

    if (sp) {
      this.spectators.delete(playerId);
    } else if (this.phase === 'lobby') {
      this.players.delete(playerId);
      if (this.paid.delete(playerId)) { this.manager.store.addCoins(playerId, this.fee); this.manager.pushProfile(playerId); }
    } else if (this.phase === 'ended') {
      this.players.delete(playerId);
    } else {
      // посреди турнира: за него играет ИИ-кот
      p.isBot = true; p.left = true; p.connected = true; p.socketId = null;
      this.systemMsg(`${p.name} сбежал с арены, его лапой играет ИИ-кот 🤖`);
    }

    const anyone = this.humans().some((h) => !h.left) || this.spectators.size > 0;
    if (!anyone) return this.manager.destroy(this.code);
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
    this.clearTimers();
    // турнир закрыт до старта — возвращаем взносы
    if (this.phase === 'lobby') {
      for (const id of this.paid) {
        try { this.manager.store.addCoins(id, this.fee); this.manager.pushProfile(id); } catch { /* профиль мог исчезнуть */ }
      }
      this.paid.clear();
    }
    for (const p of this.everyone()) if (p.dcTimer) clearTimeout(p.dcTimer);
  }

  updateSettings(requesterId, patch = {}) {
    if (requesterId !== this.hostId) throw new GameError('Настройки меняет только хозяин');
    if (patch.isPublic !== undefined) this.isPublic = !!patch.isPublic;
    if (patch.password !== undefined) this.password = cleanPassword(patch.password);
    this.broadcast();
    this.manager.roomsChanged();
  }

  // ---------------- старт и ход турнира ----------------
  start(requesterId) {
    if (requesterId !== this.hostId) throw new GameError('Начать турнир может только хозяин');
    if (this.phase !== 'lobby') throw new GameError('Турнир уже идёт');
    while (this.players.size < this.size) this.spawnBot();
    for (const p of this.players.values()) { p.eliminated = false; p.matchesWon = 0; }
    this.phase = 'running';
    this.championId = null;
    this.payouts.clear();
    this.matches = [];
    for (let r = 1; r <= this.rounds; r++) {
      const count = this.size / 2 ** r;
      for (let i = 0; i < count; i++) {
        this.matches.push({ id: `r${r}m${i}`, round: r, a: null, b: null, wins: [0, 0], winner: null, last: null, started: false, picked: new Set() });
      }
    }
    const order = shuffled([...this.players.keys()]);
    this.matches.filter((m) => m.round === 1).forEach((m, i) => { m.a = order[i * 2]; m.b = order[i * 2 + 1]; });
    this.systemMsg(pick(T.tourneyStart));
    this.beginRound(1);
    this.manager.roomsChanged();
  }

  roundMatches(r = this.round) { return this.matches.filter((m) => m.round === r); }
  activeMatches() { return this.roundMatches().filter((m) => m.a && m.b && !m.winner); }

  beginRound(r) {
    this.round = r;
    if (r > 1) {
      const prev = this.roundMatches(r - 1);
      this.roundMatches(r).forEach((m, i) => { m.a = prev[i * 2].winner; m.b = prev[i * 2 + 1].winner; });
    }
    for (const m of this.roundMatches(r)) {
      m.wins = [0, 0]; m.winner = null; m.last = null; m.started = false;
      if (m.a && m.b) this.bets.open(`${this.code}:${m.id}`);
    }
    this.systemMsg(`🏟️ ${this.roundName(r)}! ${this.roundMatches(r).map((m) => `${this.nm(m.a)} vs ${this.nm(m.b)}`).join(' · ')}`);
    this.startThrow();
  }

  nm(id) { return this.players.get(id)?.name ?? '?'; }

  startThrow() {
    this.stage = 'pick';
    this.moves = new Map();
    const active = this.activeMatches();
    const humanActive = active.some((m) => [m.a, m.b].some((id) => !this.isAuto(this.players.get(id))));
    this.at(DUR.tourneyPick, () => this.revealThrow());
    for (const m of active) {
      for (const id of [m.a, m.b]) {
        if (!this.isAuto(this.players.get(id))) continue;
        const wait = humanActive ? rand(1.5, Math.max(2.5, DUR.tourneyPick * 0.6)) : rand(0.6, 1.8);
        this.botLater(wait, () => { if (this.stage === 'pick' && !this.moves.has(id)) this.setMove(id, randomMove()); });
      }
    }
    this.broadcast();
  }

  setMove(id, move) {
    this.moves.set(id, move);
    const active = this.activeMatches();
    if (active.every((m) => this.moves.has(m.a) && this.moves.has(m.b))) {
      if (this.timer) clearTimeout(this.timer);
      this.at(0.8, () => this.revealThrow());
    }
    this.broadcast();
  }

  rpsMove(playerId, move) {
    if (!isMove(move)) throw new GameError('Такого хода нет');
    const p = this.players.get(playerId);
    if (!p) throw new GameError('Зрители только смотрят 👀');
    if (this.phase !== 'running' || this.stage !== 'pick') throw new GameError('Сейчас не время бросать лапу');
    const m = this.activeMatches().find((x) => x.a === playerId || x.b === playerId);
    if (!m) throw new GameError('Твой матч не идёт: ты выбыл или ждёшь соперника');
    if (this.moves.has(playerId)) throw new GameError('Ход уже сделан — лапы не передумывают 🐾');
    this.setMove(playerId, move);
  }

  revealThrow() {
    if (this.stage !== 'pick') return;
    const lines = [];
    for (const m of this.activeMatches()) {
      m.started = true;
      const am = this.moves.get(m.a) ?? randomMove();
      const bm = this.moves.get(m.b) ?? randomMove();
      const out = rpsDuel(am, bm);
      m.last = { a: am, b: bm, outcome: out };
      if (out === 'a') m.wins[0] += 1;
      if (out === 'b') m.wins[1] += 1;
      if (m.wins[0] >= WINS_NEEDED) m.winner = m.a;
      if (m.wins[1] >= WINS_NEEDED) m.winner = m.b;
      lines.push(`${this.nm(m.a)} ${m.wins[0]}:${m.wins[1]} ${this.nm(m.b)}`);
    }
    this.stage = 'reveal';
    this.at(DUR.tourneyReveal, () => this.afterReveal());
    this.broadcast();
  }

  afterReveal() {
    // подводим итоги закончившихся матчей раунда
    for (const m of this.roundMatches()) {
      if (!m.winner || m.settled) continue;
      m.settled = true;
      const loser = m.winner === m.a ? m.b : m.a;
      const lp = this.players.get(loser);
      if (lp) lp.eliminated = true;
      const wp = this.players.get(m.winner);
      if (wp) wp.matchesWon += 1;
      const key = `${this.code}:${m.id}`;
      if (this.bets.has(key)) {
        const payouts = this.bets.settle(key, m.winner);
        for (const [uid, sum] of payouts) {
          this.manager.pushProfile(uid);
          const who = this.viewerOf(uid);
          if (who) this.systemMsg(sum > 0 ? `🪙 ${who.name} угадал и забрал ${sum} мяу-коинов` : `🪙 ${who.name} не угадал исход матча`, { to: uid });
        }
      }
      this.systemMsg(`🏆 ${this.nm(m.winner)} побеждает ${this.nm(loser)} (${m.wins[0]}:${m.wins[1]})`);
    }
    if (this.activeMatches().length) return this.startThrow();
    if (this.round >= this.rounds) return this.finish();
    this.beginRound(this.round + 1);
  }

  finish() {
    this.clearTimers();
    const final = this.roundMatches(this.rounds)[0];
    this.championId = final.winner;
    this.phase = 'ended';
    this.stage = 'idle';
    this.endsAt = null;
    const runnerUp = final.winner === final.a ? final.b : final.a;
    const store = this.manager.store;
    this.systemMsg(`👑 Чемпион КНБ-турнира — ${this.nm(this.championId)}!`);
    for (const p of this.humans()) {
      if (p.left) continue;
      const champ = p.id === this.championId;
      let pay = 0;
      try {
        if (champ) pay = this.prize;
        else if (p.id === runnerUp && this.fee > 0) pay = this.fee; // финалист возвращает взнос
        if (pay) store.addCoins(p.id, pay);
        this.payouts.set(p.id, pay);
        const r = store.recordRps(p.id, { won: p.matchesWon > 0, champion: champ });
        this.manager.hub.emit(p.socketId, 'profile:update', r.profile, r.unlocked);
      } catch (err) { console.error('Итоги турнира', err); }
    }
    this.broadcast();
    this.manager.roomsChanged();
  }

  rematch(requesterId) {
    if (requesterId !== this.hostId) throw new GameError('Новый турнир начинает хозяин');
    if (this.phase !== 'ended') throw new GameError('Турнир ещё не закончился');
    for (const [id, p] of this.players) if (p.left || p.isBot) { this.players.delete(id); }
    // взнос — за каждый турнир
    for (const p of [...this.players.values()]) {
      if (this.fee > 0) {
        try { this.manager.store.addCoins(p.id, -this.fee); this.paid.add(p.id); this.manager.pushProfile(p.id); } catch {
          this.players.delete(p.id);
          const prof = this.manager.store.get(p.id);
          if (prof) this.spectators.set(p.id, Object.assign(makeWatcher(prof), { socketId: p.socketId, connected: p.connected }));
        }
      }
    }
    this.phase = 'lobby';
    this.round = 0; this.matches = []; this.championId = null; this.stage = 'idle'; this.endsAt = null;
    this.payouts.clear();
    this.systemMsg('Новая сетка! Зови котов — и вперёд, к лапам 🐾');
    this.broadcast();
    this.manager.roomsChanged();
  }

  // ---------------- ставки ----------------
  rpsBet(playerId, { on, amount, matchId } = {}) {
    const viewer = this.viewerOf(playerId);
    if (!viewer || viewer.isBot) throw new GameError('Ставки делают только люди');
    const m = this.matches.find((x) => x.id === matchId);
    if (!m || !m.a || !m.b) throw new GameError('Такого матча нет');
    if (!this.canBet(playerId, m)) throw new GameError('На этот матч ставки не принимаются');
    if (![m.a, m.b].includes(on)) throw new GameError('Выбери одного из игроков матча');
    this.bets.place(`${this.code}:${m.id}`, playerId, on, Number(amount));
    const profile = this.manager.store.get(playerId);
    this.hub.emit(viewer.socketId, 'profile:update', profile, []);
    this.broadcast();
    return { profile };
  }

  canBet(viewerId, m) {
    const key = `${this.code}:${m.id}`;
    const viewer = this.viewerOf(viewerId);
    return this.phase === 'running' && m.round === this.round && !!m.a && !!m.b && !m.winner && !m.started
      && this.bets.has(key) && !!viewer && !viewer.isBot && ![m.a, m.b].includes(viewerId) && !this.bets.mine(key, viewerId);
  }

  // ---------------- чат ----------------
  canSee(_p, m) { return m.channel !== 'system' || !m.to || m.to === _p.id; }

  pushChat(msg) {
    const m = { id: ++this.chatSeq, ts: Date.now(), ...msg };
    this.chatLog.push(m);
    if (this.chatLog.length > 200) this.chatLog.shift();
    for (const p of this.everyone()) if (this.canSee(p, m)) this.sendRaw(p, 'chat:message', m);
    return m;
  }

  systemMsg(text, extra = {}) { return this.pushChat({ channel: 'system', text, ...extra }); }

  chat(playerId, rawText, stickerId = null) {
    const p = this.viewerOf(playerId);
    if (!p) throw new GameError('Тебя нет в этом турнире');
    const sticker = stickerId ? STICKERS.find((x) => x.id === stickerId) : null;
    if (stickerId && !sticker) throw new GameError('Такого стикера нет');
    const text = sticker ? `🖼️ ${sticker.name}` : cleanText(rawText);
    if (!text) throw new GameError('Пустое мяу не засчитано');
    const now = Date.now();
    if (now - p.lastChat < this.ms(0.5)) throw new GameError('Не так быстро, котик 🐾');
    p.lastChat = now;
    const low = text.toLowerCase();
    const mentions = this.everyone().filter((m) => !m.isBot && m.id !== p.id && low.includes(`@${m.name.toLowerCase()}`)).map((m) => m.id);
    return this.pushChat({ channel: 'day', text, from: { id: p.id, name: p.name, avatar: p.avatar }, ...(sticker ? { sticker: sticker.id } : mentions.length ? { mentions } : {}) });
  }

  react(playerId, msgId, emoji) {
    const p = this.viewerOf(playerId);
    if (!p) throw new GameError('Тебя нет в этом турнире');
    if (!REACTIONS.includes(emoji)) throw new GameError('Такой реакции нет');
    const m = this.chatLog.find((x) => x.id === msgId);
    if (!m || m.channel === 'system') throw new GameError('Это сообщение не найдено');
    m.reactions ??= {};
    const list = (m.reactions[emoji] ??= []);
    const i = list.indexOf(p.id);
    if (i >= 0) list.splice(i, 1); else list.push(p.id);
    if (!list.length) delete m.reactions[emoji];
    for (const v of this.everyone()) this.sendRaw(v, 'chat:reaction', { id: m.id, reactions: m.reactions });
  }

  // ---------------- отправка состояния ----------------
  sendRaw(p, event, ...args) {
    if (p.isBot || !p.connected || !p.socketId) return;
    this.hub.emit(p.socketId, event, ...args);
  }
  sendState(p) { this.sendRaw(p, 'tourney:state', this.view(p.id)); }
  broadcast() {
    if (this.destroyed) return;
    for (const p of this.everyone()) this.sendState(p);
  }

  view(viewerId) {
    const me = this.players.get(viewerId);
    const mine = me ? this.activeMatches().find((m) => m.a === viewerId || m.b === viewerId) : null;
    return {
      kind: 'tourney',
      code: this.code,
      phase: this.phase,
      hostId: this.hostId,
      isPublic: this.isPublic,
      hasPassword: !!this.password,
      size: this.size,
      fee: this.fee,
      prize: this.prize,
      players: [...this.players.values()].map((p) => ({
        id: p.id, name: p.name, avatar: p.avatar, frame: p.frame, isBot: p.isBot,
        connected: p.isBot || p.connected, isHost: p.id === this.hostId, eliminated: p.eliminated,
      })),
      round: this.round,
      roundName: this.round ? this.roundName() : '',
      stage: this.stage,
      endsAt: this.endsAt,
      serverNow: Date.now(),
      matches: this.matches.map((m) => {
        const key = `${this.code}:${m.id}`;
        const st = this.bets.stats(key);
        return {
          id: m.id, round: m.round, a: m.a, b: m.b, wins: [...m.wins], winner: m.winner,
          picked: [m.a ? this.moves.has(m.a) && this.stage === 'pick' : false, m.b ? this.moves.has(m.b) && this.stage === 'pick' : false],
          last: this.stage === 'reveal' || m.winner || m.started ? m.last : null,
          betsTotal: st.total, myBet: this.bets.mine(key, viewerId), bettable: this.canBet(viewerId, m),
        };
      }),
      me: {
        id: viewerId,
        spectator: !me,
        eliminated: !!me?.eliminated,
        matchId: mine?.id ?? null,
        myMove: this.moves.get(viewerId) ?? null,
      },
      championId: this.championId,
      payout: this.payouts.get(viewerId) ?? 0,
    };
  }

  summary() {
    const host = this.viewerOf(this.hostId);
    return {
      kind: 'tourney', code: this.code, hostName: host?.name ?? '—', hostAvatar: host?.avatar ?? DEFAULT_AVATAR,
      players: this.players.size, maxPlayers: this.size, hasPassword: !!this.password,
      mode: 'classic', fee: this.fee, running: this.phase !== 'lobby',
    };
  }

  // Игровые действия, которых в турнире нет
  warmupToggle() { throw new GameError('Разминка — только в лобби «Мафии»'); }
}
