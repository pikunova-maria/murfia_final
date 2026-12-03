// ============================================================
// КНБ внутри комнаты «Мафии»: дуэль при ничьей в голосовании (со ставками)
// и разминка в лобби. Методы подмешиваются в Room (Object.assign в game.js).
// ============================================================
import { RPS_NAMES } from '../shared/constants.js';
import T, { pick } from './texts.js';
import { GameError } from './errors.js';
import { duel as rpsDuel, isMove, judgeMany, randomMove } from './rps.js';

const rand = (min, max) => min + Math.random() * (max - min);
const shuffled = (arr) => {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
};

export const rpsMixin = {
  initRps() {
    this.duel = null;
    this.warm = { volunteers: new Set(), scores: new Map(), round: null, timer: null, no: 0, strikes: new Map() };
  },

  /** Ход в КНБ: в дуэли при ничьей или в разминке в лобби */
  rpsMove(playerId, move) {
    if (!isMove(move)) throw new GameError('Такого хода нет');
    if (this.phase === 'duel') return this.duelMove(playerId, move);
    if (this.phase === 'lobby') return this.warmMove(playerId, move);
    throw new GameError('Сейчас не время для КНБ');
  },

  // ---------------------------------------------------------------
  // Дуэль при ничьей
  // ---------------------------------------------------------------
  startDuel(ids, tally, snapshot) {
    const names = ids.map((id) => this.get(id).name).join(' и ');
    this.setPhase('duel', 0);
    this.duel = {
      ids: [...ids], pool: [...ids], round: 1, draws: 0, stage: 'pick', moves: new Map(), reveal: null,
      tally, snapshot, exiledId: null, betKey: `duel:${this.night}:${this.day}`,
    };
    // ставки — только на дуэль двоих
    if (ids.length === 2 && this.settings.bets) this.bets.open(this.duel.betKey);
    const text = T.fill(pick(T.duelStart), { names });
    this.systemMsg(text);
    this.emit({ kind: 'phase', phase: 'duel', text });
    this.beginDuelRound();
  },

  beginDuelRound() {
    const d = this.duel;
    d.stage = 'pick';
    d.moves = new Map();
    d.reveal = null;
    const round = d.round;
    this.schedule(this.dur.duel, () => this.revealDuel());
    for (const id of d.pool) {
      const p = this.get(id);
      if (p && this.isAuto(p)) {
        this.bots.later(rand(1500, Math.max(2500, this.dur.duel * 1000 * 0.7)), () => {
          if (this.duel === d && d.round === round && d.stage === 'pick') this.duelMove(id, randomMove());
        });
      }
    }
    this.broadcast();
  },

  duelMove(playerId, move) {
    const d = this.duel;
    if (this.phase !== 'duel' || !d || d.stage !== 'pick') throw new GameError('Сейчас не время для дуэли');
    if (!d.pool.includes(playerId)) throw new GameError('Ты не участвуешь в дуэли');
    if (d.moves.has(playerId)) throw new GameError('Ход уже сделан — лапы не передумывают 🐾');
    d.moves.set(playerId, move);
    if (d.pool.every((id) => d.moves.has(id))) this.finishSoon(() => this.revealDuel());
    this.broadcast();
  },

  revealDuel() {
    const d = this.duel;
    if (!d || d.stage !== 'pick') return;
    const auto = [];
    for (const id of d.pool) if (!d.moves.has(id)) { d.moves.set(id, randomMove()); auto.push(id); }
    const j = judgeMany(d.moves);
    const reveal = { round: d.round, moves: Object.fromEntries(d.moves), outcome: j.outcome, safe: [], pool: [...d.pool], auto };
    if (j.outcome === 'result') {
      reveal.safe = j.winners;
      d.pool = j.losers;
      reveal.pool = [...d.pool];
      d.draws = 0;
    } else {
      d.draws += 1;
    }
    d.reveal = reveal;
    d.stage = 'reveal';
    const nm = (id) => this.get(id)?.name ?? '?';
    const line = Object.keys(reveal.moves).map((id) => `${nm(id)} — ${RPS_NAMES[reveal.moves[id]].toLowerCase()}`).join(', ');
    this.systemMsg(`🐾 Раунд ${d.round}: ${line}${j.outcome === 'draw' ? ' → ничья, играем снова!' : ` → спасён: ${j.winners.map(nm).join(', ')}`}`);
    this.emit({ kind: 'duel', reveal });
    this.schedule(this.dur.duelReveal, () => this.afterDuelReveal());
    this.broadcast();
  },

  afterDuelReveal() {
    const d = this.duel;
    if (!d) return;
    if (d.pool.length === 1) return this.endDuel(d.pool[0]);
    if (d.draws >= 3) return this.endDuel(d.pool[Math.floor(Math.random() * d.pool.length)], true);
    d.round += 1;
    this.beginDuelRound();
  },

  endDuel(loserId, byLot = false) {
    const d = this.duel;
    d.stage = 'done';
    d.exiledId = loserId;
    const store = this.manager.store;
    // Ставки: выигрывает тот дуэлянт, которого не изгнали
    let payouts = new Map();
    if (d.ids.length === 2 && this.bets.has(d.betKey)) {
      payouts = this.bets.settle(d.betKey, d.ids.find((x) => x !== loserId));
    }
    // Статистика КНБ у дуэлянтов-людей
    for (const id of d.ids) {
      const p = this.get(id);
      if (!p || p.isBot || p.left) continue;
      try {
        const r = store.recordRps(id, { won: id !== loserId });
        this.sendEventRaw(p, 'profile:update', r.profile, r.unlocked);
      } catch (err) { console.error('recordRps', err); }
    }
    // Каждому — личное событие с его выплатой; профили игроков со ставками обновляем
    for (const m of this.everyone()) {
      this.sendEventTo(m, { kind: 'duelEnd', exiledId: loserId, payout: payouts.get(m.id) ?? 0 });
      if (payouts.has(m.id)) this.sendEventRaw(m, 'profile:update', store.get(m.id), []);
    }
    if (byLot) this.systemMsg('🎲 Лапы всё время совпадали — жребий решил судьбу!');
    this.finishVote(loserId, d.tally, d.snapshot);
  },

  /** Ставка мяу-коинов на дуэлянта (только на дуэль двоих, до первого хода) */
  rpsBet(playerId, { on, amount } = {}) {
    const d = this.duel;
    if (this.phase !== 'duel' || !d) throw new GameError('Ставки сейчас не принимаются');
    if (!this.settings.bets || d.ids.length !== 2 || !this.bets.has(d.betKey)) throw new GameError('На эту дуэль ставки не принимаются');
    if (d.round !== 1 || d.stage !== 'pick') throw new GameError('Ставки принимаются только до первого раунда');
    const m = this.viewerOf(playerId);
    if (!m || m.isBot) throw new GameError('Ставки делают только люди');
    if (d.ids.includes(playerId)) throw new GameError('Дуэлянты не ставят на себя 😼');
    if (!d.ids.includes(on)) throw new GameError('Выбери одного из дуэлянтов');
    this.bets.place(d.betKey, playerId, on, Number(amount));
    const profile = this.manager.store.get(playerId);
    this.sendEventRaw(m, 'profile:update', profile, []);
    this.broadcast();
    return { profile };
  },

  duelView(viewerId) {
    const d = this.duel;
    if (this.phase !== 'duel' || !d) return null;
    const viewer = this.viewerOf(viewerId);
    const bettable = d.ids.length === 2 && this.settings.bets && this.bets.has(d.betKey) && d.round === 1 && d.stage === 'pick'
      && !d.ids.includes(viewerId) && !!viewer && !viewer.isBot && !this.bets.mine(d.betKey, viewerId);
    const st = this.bets.stats(d.betKey);
    return {
      ids: d.ids, pool: d.pool, round: d.round, stage: d.stage,
      picked: [...d.moves.keys()], myMove: d.moves.get(viewerId) ?? null, reveal: d.reveal,
      bettable, myBet: this.bets.mine(d.betKey, viewerId), betsTotal: st.total, betsCount: st.count,
      exiledId: d.exiledId,
    };
  },

  // ---------------------------------------------------------------
  // Разминка в лобби: «Пока ждём — сыграем?»
  // ---------------------------------------------------------------
  warmLater(sec, fn) {
    const w = this.warm;
    if (w.timer) clearTimeout(w.timer);
    w.timer = setTimeout(() => { w.timer = null; if (!this.destroyed) this.guard(fn); }, this.ms(sec));
  },

  stopWarmup() {
    const w = this.warm;
    if (!w) return;
    if (w.timer) clearTimeout(w.timer);
    w.timer = null;
    w.round = null;
    w.volunteers.clear();
    w.scores.clear();
    w.strikes.clear();
  },

  warmupToggle(playerId, on) {
    if (this.phase !== 'lobby') throw new GameError('Разминка работает только в лобби');
    const p = this.players.get(playerId);
    if (!p || p.isBot) throw new GameError('Разминка — для игроков за столом');
    const w = this.warm;
    if (on) w.volunteers.add(playerId); else w.volunteers.delete(playerId);
    w.strikes.delete(playerId);
    if (w.volunteers.size && !w.round && !w.timer) this.warmLater(1.2, () => this.startWarmRound());
    this.broadcast();
  },

  startWarmRound() {
    const w = this.warm;
    if (this.phase !== 'lobby') return;
    const vols = shuffled([...w.volunteers].filter((id) => this.players.has(id)));
    if (!vols.length) { w.round = null; this.broadcast(); return; }
    const pairs = [];
    for (let i = 0; i < vols.length; i += 2) pairs.push({ a: vols[i], b: vols[i + 1] ?? null, moves: {}, vmove: null, result: null });
    w.round = { no: ++w.no, stage: 'pick', pairs, endsAt: Date.now() + this.ms(this.dur.warmupPick) };
    this.warmLater(this.dur.warmupPick, () => this.revealWarm());
    this.broadcast();
  },

  warmMove(playerId, move) {
    const r = this.warm.round;
    if (!r || r.stage !== 'pick') throw new GameError('Раунд разминки ещё не начался: нажми «Играть» 🐾');
    const pair = r.pairs.find((x) => x.a === playerId || x.b === playerId);
    if (!pair) throw new GameError('Ты не в этом раунде: подожди следующий');
    if (pair.moves[playerId]) throw new GameError('Ход уже сделан');
    pair.moves[playerId] = move;
    const done = r.pairs.every((x) => x.moves[x.a] && (x.b === null || x.moves[x.b]));
    if (done) this.warmLater(0.8, () => this.revealWarm());
    this.broadcast();
  },

  revealWarm() {
    const w = this.warm;
    const r = w.round;
    if (!r || r.stage !== 'pick') return;
    for (const pair of r.pairs) {
      for (const id of [pair.a, pair.b].filter(Boolean)) {
        if (!pair.moves[id]) { pair.moves[id] = randomMove(); w.strikes.set(id, (w.strikes.get(id) || 0) + 1); } else w.strikes.set(id, 0);
      }
      const am = pair.moves[pair.a];
      const bm = pair.b ? pair.moves[pair.b] : randomMove();
      if (!pair.b) pair.vmove = bm;
      pair.result = rpsDuel(am, bm);
      if (pair.result === 'a') w.scores.set(pair.a, (w.scores.get(pair.a) || 0) + 1);
      if (pair.result === 'b' && pair.b) w.scores.set(pair.b, (w.scores.get(pair.b) || 0) + 1);
    }
    r.stage = 'reveal';
    r.endsAt = Date.now() + this.ms(this.dur.warmupReveal);
    // молчуны (два раунда без хода) выбывают из разминки
    for (const [id, n] of w.strikes) if (n >= 2) { w.volunteers.delete(id); w.strikes.delete(id); }
    this.warmLater(this.dur.warmupReveal, () => this.afterWarmReveal());
    this.broadcast();
  },

  afterWarmReveal() {
    const w = this.warm;
    w.round = null;
    if (w.volunteers.size && this.phase === 'lobby') this.startWarmRound();
    else this.broadcast();
  },

  warmupView(viewerId) {
    if (this.phase !== 'lobby') return null;
    const w = this.warm;
    const r = w.round;
    let round = null;
    if (r) {
      round = { no: r.no, stage: r.stage, endsAt: r.endsAt, opponent: null, myMove: null, reveal: null };
      const pair = r.pairs.find((x) => x.a === viewerId || x.b === viewerId);
      if (pair) {
        const oppId = pair.a === viewerId ? pair.b : pair.a;
        const opp = oppId ? this.players.get(oppId) : null;
        round.opponent = opp
          ? { id: opp.id, name: opp.name, avatar: opp.avatar, virtual: false }
          : { id: 'virtual', name: 'Спарринг-кот', avatar: 'exotic', virtual: true };
        round.myMove = pair.moves[viewerId] ?? null;
        if (r.stage === 'reveal') {
          const iAmA = pair.a === viewerId;
          const outcome = pair.result === 'draw' ? 'draw' : (pair.result === 'a') === iAmA ? 'win' : 'lose';
          round.reveal = { my: pair.moves[viewerId], opp: oppId ? pair.moves[oppId] : pair.vmove, outcome };
        }
      }
    }
    return { joined: w.volunteers.has(viewerId), volunteers: [...w.volunteers], scores: Object.fromEntries(w.scores), round };
  },
};
