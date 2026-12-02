// ============================================================
// ИИ-коты: случайность + стратегии + блеф и доверие.
// Боты действуют через те же методы комнаты, что и люди
// (nightAction / vote / chat), поэтому не могут «читерить».
// Автопилот (потерявший связь человек) использует тот же мозг.
//
// Блеф и «клеймы» (заявления ролей):
//  • Чёрный Кот иногда днём называется мирной ролью («я доктор») или даже «детективом»
//    и обвиняет невиновного.
//  • Настоящий детектив НЕ палит себя сразу: сперва лишь «подталкивает» к нужному голосованию,
//    раскрывается со 2-го дня или когда его самого собираются изгнать.
//  • Доверие: бот-горожанин верит единственному клейму; два клейма одной роли — повод
//    подозревать обоих; настоящий детектив/доктор сразу узнаёт самозванца; после
//    раскрытия роли погибшего все видят, кто на самом деле врал.
// ============================================================
import { STEP_ROLES, isMafia, teamOf } from './config.js';
import { ROLE_META } from '../shared/constants.js';
import T, { pick } from './texts.js';

const rand = (min, max) => min + Math.random() * (max - min);
const sample = (arr) => arr[Math.floor(Math.random() * arr.length)];

/** Рулетка: выбрать элемент с вероятностью, пропорциональной весу */
function roulette(items, weightOf) {
  const weights = items.map((i) => Math.max(0.01, weightOf(i)));
  let r = Math.random() * weights.reduce((a, b) => a + b, 0);
  for (let i = 0; i < items.length; i++) {
    r -= weights[i];
    if (r <= 0) return items[i];
  }
  return items[items.length - 1];
}

const CLAIMABLE = ['doctor', 'detective'];

export class Bots {
  constructor(room) {
    this.room = room;
    this.timers = new Set();
    this.mem = new Map(); // id бота → память
  }

  reset() { this.clear(); this.mem.clear(); this.room.claims?.clear(); }

  clear() {
    for (const t of this.timers) clearTimeout(t);
    this.timers.clear();
  }

  /** Отложенное действие: ms — «игровые» миллисекунды (ускоряются вместе с игрой) */
  later(ms, fn) {
    const t = setTimeout(() => {
      this.timers.delete(t);
      if (!this.room.destroyed) this.room.guard(fn);
    }, ms / this.room.speed);
    this.timers.add(t);
  }

  memOf(id) {
    let m = this.mem.get(id);
    if (!m) {
      m = { suspicion: new Map(), knownMafia: new Set(), knownTown: new Set(), claimedDay: 0 };
      this.mem.set(id, m);
    }
    return m;
  }

  auto(p) { return p && p.alive && (p.isBot || p.autopilot); }
  get claims() { return this.room.claims; }
  bump(mem, id, delta) { mem.suspicion.set(id, (mem.suspicion.get(id) || 0) + delta); }

  // ---------------------------------------------------------------
  // Ночь
  // ---------------------------------------------------------------
  onNightStep(step, actors) {
    for (const a of actors) {
      if (!this.auto(a)) continue;
      const span = this.room.dur.steps[step] * 1000; // длительность шага в комнате (настройки хозяина / обучение)
      this.later(rand(Math.min(2500, span * 0.3), Math.max(3000, span * 0.6)), () => this.doNight(a.id, step));
    }
  }

  /** Заявил ли кот целебную/сыскную роль (живой, не из моей банды) */
  claimWeight(me, targetId) {
    const c = this.claims.get(targetId);
    if (!c || !CLAIMABLE.includes(c.role)) return 0;
    return c.role === 'detective' ? 4 : 3;
  }

  doNight(id, step) {
    const room = this.room;
    const p = room.get(id);
    if (!this.auto(p) || room.phase !== 'night' || room.step !== step || !room.stepActive) return;
    const targets = room.targetsFor(p);
    if (!targets.length) return;
    const mem = this.memOf(id);

    try {
      switch (p.role) {
        case 'mafia':
        case 'godfather': {
          // Банда стремится к согласию, а мишенью чаще становится заявивший «детектива/доктора»,
          // если он не из банды (настоящие мафиози знают, кто блефует в их пользу)
          const votes = [...room.nightState.mafia.values()].filter((t) => targets.includes(t));
          let target;
          if (votes.length && Math.random() < 0.7 && p.role !== 'godfather') target = sample(votes);
          else target = roulette(targets, (t) => 1 + this.claimWeight(p, t));
          if (Math.random() < 0.6) {
            try { room.chat(id, T.fill(pick(T.mafiaChatter), { name: room.get(target).name })); } catch { /* антиспам */ }
          }
          room.nightAction(id, { targetId: target });
          break;
        }
        case 'maniac':
          room.nightAction(id, { targetId: sample(targets) });
          break;
        case 'doctor': {
          // Лечит того, кому доверяет: заявленного детектива без подозрений; иногда — себя
          const trusted = targets.filter((t) => t !== id && this.claims.get(t)?.role === 'detective' && (mem.suspicion.get(t) || 0) <= 0.5);
          let target;
          if (trusted.length && Math.random() < 0.55) target = sample(trusted);
          else target = targets.includes(id) && Math.random() < 0.25 ? id : sample(targets);
          room.nightAction(id, { targetId: target });
          break;
        }
        case 'detective': {
          const { result } = room.nightAction(id, { targetId: sample(targets) });
          const last = p.investigations[p.investigations.length - 1];
          if (last) (result === 'mafia' ? mem.knownMafia : mem.knownTown).add(last.id);
          break;
        }
        case 'cupid': {
          const [a, b] = [...targets].sort(() => Math.random() - 0.5);
          room.nightAction(id, { targetId: a, targetId2: b });
          break;
        }
        default:
      }
    } catch { /* ход мог стать недопустимым — это нормально */ }
  }

  // ---------------------------------------------------------------
  // День: болтовня, клеймы и голосование
  // ---------------------------------------------------------------
  onDay() {
    for (const p of this.room.alive()) {
      if (!this.auto(p) || p.autopilot) continue; // автопилот молчит: не выдаём себя за человека
      const count = Math.random() < 0.6 ? 1 : 2;
      for (let i = 0; i < count; i++) this.later(rand(Math.min(6000, this.room.dur.day * 250), this.room.dur.day * 1000 * 0.8), () => this.chatter(p.id));
    }
  }

  chatter(id) {
    const room = this.room;
    const p = room.get(id);
    if (!this.auto(p) || (room.phase !== 'day' && room.phase !== 'vote')) return;
    const others = room.alive().filter((x) => x.id !== id);
    if (!others.length) return;
    if (this.maybeClaim(p, others)) return;
    const r = Math.random();
    let text;
    if (r < 0.5) text = T.fill(pick(T.botChatter.accuse), { name: this.suspectOf(p, others, false).name });
    else if (r < 0.75) text = pick(T.botChatter.defend);
    else text = pick(T.botChatter.meow);
    try { room.chat(id, text); } catch { /* антиспам: пропускаем реплику */ }
  }

  /**
   * Заявление роли. Возвращает true, если бот что-то заявил.
   * Мафия блефует; доктор прячется; детектив раскрывается не раньше 2-го дня.
   */
  maybeClaim(p, others) {
    const room = this.room;
    const mem = this.memOf(p.id);
    if (this.claims.has(p.id) || mem.claimedDay === room.day) return false;
    const taken = new Set([...this.claims.entries()].filter(([cid]) => room.get(cid)?.alive).map(([, c]) => c.role));

    if (isMafia(p.role)) {
      if (Math.random() > 0.3 || room.day < 1) return false;
      const free = CLAIMABLE.filter((r) => !taken.has(r));
      if (!free.length) return false;
      const role = free.length === 2 ? (Math.random() < 0.6 ? 'doctor' : 'detective') : free[0];
      const town = others.filter((o) => !isMafia(o.role));
      if (!town.length) return false;
      if (role === 'detective') {
        const victim = sample(town);
        return this.announce(p, role, T.fill(pick(T.claims.detectiveFake), { name: victim.name }), victim.id, true);
      }
      return this.announce(p, role, T.fill(pick(T.claims.doctor), { name: sample(others).name }), null, true);
    }

    if (p.role === 'detective') {
      const known = others.find((o) => mem.knownMafia.has(o.id));
      // прячется: раскрывается не в 1-й день и не всегда
      if (known && room.day >= 2 && Math.random() < 0.45) {
        return this.announce(p, 'detective', T.fill(pick(T.claims.detectiveTrue), { name: known.name }), known.id, false);
      }
      return false;
    }
    if (p.role === 'doctor' && room.day >= 3 && Math.random() < 0.12 && !taken.has('doctor')) {
      return this.announce(p, 'doctor', T.fill(pick(T.claims.doctor), { name: sample(others).name }), null, false);
    }
    return false;
  }

  announce(p, role, text, accuses, fake) {
    try {
      this.room.chat(p.id, text);
    } catch { return false; } // антиспам: заявим позже
    const claim = { role, accuses, fake, day: this.room.day };
    this.claims.set(p.id, claim);
    this.memOf(p.id).claimedDay = this.room.day;
    this.onClaim(p.id, claim);
    return true;
  }

  /** Все боты реагируют на заявление: доверие, самозванцы, конфликты */
  onClaim(claimerId, claim) {
    const room = this.room;
    const claimer = room.get(claimerId);
    const rivals = [...this.claims.entries()].filter(([cid, c]) => cid !== claimerId && c.role === claim.role && room.get(cid)?.alive);
    for (const b of room.players.values()) {
      if (b.id === claimerId || !this.auto(b)) continue;
      const mem = this.memOf(b.id);
      if (isMafia(b.role)) {
        // банда знает правду: поддерживает «своего» блефующего и давит на обвинённого
        if (isMafia(claimer.role)) { if (claim.accuses) this.bump(mem, claim.accuses, 2.5); } else if (claim.accuses && isMafia(room.get(claim.accuses)?.role)) this.bump(mem, claimerId, 3);
        continue;
      }
      // настоящий детектив/доктор мгновенно узнаёт самозванца
      if (b.role === claim.role) { this.bump(mem, claimerId, 8); mem.knownMafia.add(claimerId); continue; }
      if (rivals.length) {
        // два клейма одной роли: врёт минимум один
        this.bump(mem, claimerId, 1.6);
        for (const [rid] of rivals) this.bump(mem, rid, 1.6);
      } else if (claim.role === 'detective' && claim.accuses) {
        if (Math.random() < 0.65) { this.bump(mem, claim.accuses, 2.5); this.bump(mem, claimerId, -1); } else this.bump(mem, claimerId, 0.8);
      } else if (claim.role === 'doctor') {
        this.bump(mem, claimerId, -0.6);
      }
    }
  }

  /** Самый подозрительный для этого бота кот (с лёгкой случайностью). certain — для голосования */
  suspectOf(me, others, certain = true) {
    const mem = this.memOf(me.id);
    if (!isMafia(me.role)) {
      const known = others.find((o) => mem.knownMafia.has(o.id));
      // настоящий детектив в болтовне лишь «подталкивает» (не всегда называет известного), но голосует точно
      if (known && (certain || me.role !== 'detective' || Math.random() < 0.6)) return known;
    }
    return roulette(others, (o) => this.weight(me, mem, o));
  }

  weight(me, mem, o) {
    let w = 1 + (mem.suspicion.get(o.id) || 0);
    if (mem.knownTown.has(o.id)) w *= 0.1;
    if (isMafia(me.role) && isMafia(o.role)) w = 0; // мафия не голосует против своих
    // Эффект толпы: присоединяемся к тому, кого уже много хотят изгнать
    const crowd = this.room.tally()[o.id] || 0;
    w += crowd * 0.8;
    return w;
  }

  onVote() {
    for (const p of this.room.alive()) {
      if (!this.auto(p)) continue;
      const vs = this.room.dur.vote * 1000;
      this.later(rand(Math.min(3000, vs * 0.2), Math.max(4000, vs * 0.75)), () => this.doVote(p.id));
      // спецроль под угрозой изгнания раскрывается
      if (p.role === 'doctor' || p.role === 'detective') {
        this.later(rand(Math.min(5000, vs * 0.3), Math.max(6000, vs * 0.6)), () => this.defend(p.id));
      }
    }
  }

  /** Меня хотят изгнать: «я доктор/детектив, не трогайте!» */
  defend(id) {
    const room = this.room;
    const p = room.get(id);
    if (!this.auto(p) || room.phase !== 'vote' || this.claims.has(id)) return;
    const threat = room.tally()[id] || 0;
    if (threat < Math.max(2, Math.ceil(room.alive().length / 4))) return;
    const mem = this.memOf(id);
    const text = T.fill(pick(T.claims.threat), { role: ROLE_META[p.role].name });
    try { room.chat(id, text); } catch { return; }
    let accuses = null;
    if (p.role === 'detective') accuses = [...mem.knownMafia].find((x) => room.get(x)?.alive) ?? null;
    const claim = { role: p.role, accuses, fake: false, day: room.day, threat: true };
    this.claims.set(id, claim);
    this.onClaim(id, claim);
  }

  doVote(id) {
    const room = this.room;
    const p = room.get(id);
    if (!this.auto(p) || room.phase !== 'vote') return;
    const others = room.alive().filter((x) => x.id !== id && !(isMafia(p.role) && isMafia(x.role)));
    if (!others.length) return;
    try {
      if (Math.random() < 0.06) return room.vote(id, null); // иногда воздерживаются
      room.vote(id, this.suspectOf(p, others, true).id);
    } catch { /* фаза могла смениться */ }
  }

  /** Человек потерял связь/ушёл посреди партии: подключаем мозг к текущей фазе */
  onAutopilot(p) {
    const room = this.room;
    if (!p.alive) return;
    if (room.phase === 'night' && room.stepActive && STEP_ROLES[room.step].includes(p.role) && !room.nightState.acted.has(p.id)) {
      this.later(rand(2000, 6000), () => this.doNight(p.id, room.step));
    } else if (room.phase === 'vote' && !room.votes.has(p.id)) {
      this.later(rand(2000, 8000), () => this.doVote(p.id));
    }
  }

  // ---------------------------------------------------------------
  // Наблюдения за ходом партии (для стратегии)
  // ---------------------------------------------------------------
  /** Роль мёртвого раскрыта: уличаем лжецов, заявлявших ту же роль, и фиксируем заявившего ложно */
  exposeLiars(dead) {
    const room = this.room;
    for (const [cid, c] of this.claims) {
      if (cid === dead.id || !room.get(cid)?.alive) continue;
      // тот, чью роль только что раскрыли, настоящий — значит второй заявитель этой роли лжёт
      if (c.role === dead.role && CLAIMABLE.includes(c.role)) {
        for (const b of room.players.values()) {
          if (!this.auto(b) || isMafia(b.role) || b.id === cid) continue;
          const mem = this.memOf(b.id);
          this.bump(mem, cid, 6);
          mem.knownMafia.add(cid);
        }
        const liar = room.get(cid);
        const speaker = [...room.players.values()].find((b) => this.auto(b) && !isMafia(b.role) && b.id !== cid);
        if (speaker && liar && Math.random() < 0.7) {
          this.later(rand(1500, 5000), () => {
            if (room.phase === 'day' || room.phase === 'vote') {
              try { room.chat(speaker.id, T.fill(pick(T.claims.liarExposed), { name: liar.name, role: ROLE_META[dead.role].name })); } catch { /* антиспам */ }
            }
          });
        }
      }
    }
  }

  /** Изгнан кот: его роль раскрыта. Кто голосовал за мирного — подозрителен, за мафию — вероятно честен */
  observeExecution(dead, votes) {
    const team = teamOf(dead.role);
    for (const p of this.room.players.values()) {
      if (!p.isBot && !p.autopilot) continue;
      const mem = this.memOf(p.id);
      mem.knownMafia.delete(dead.id);
      for (const [voter, target] of votes) {
        if (target !== dead.id || voter === p.id) continue;
        this.bump(mem, voter, team === 'town' ? 1.5 : -0.7);
      }
      // обвинения мёртвого детектива остаются в силе; изгнанная мафия, на которую указывали, подтверждает заявителя
      for (const [cid, c] of this.claims) {
        if (c.accuses === dead.id && team === 'mafia' && p.id !== cid) this.bump(mem, cid, -2);
        if (c.accuses === dead.id && team === 'town' && p.id !== cid) this.bump(mem, cid, 2); // «детектив» оклеветал мирного
      }
    }
    this.exposeLiars(dead);
  }

  /** Погибшие ночью: роль раскрыта — убираем их из списка известных мафиози и уличаем самозванцев */
  observeDeaths(deaths) {
    for (const d of deaths) {
      for (const mem of this.mem.values()) mem.knownMafia.delete(d.id);
      this.exposeLiars(d);
    }
  }
}
