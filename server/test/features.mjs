// ============================================================
// Тесты новых механик без сети: экономика и ELO, магазин, ежедневный бонус, пароли и настройки комнат,
// «Мурфия-ТВ», дуэль КНБ при ничьей со ставками, разминка в лобби, КНБ-турнир, реакции, блеф ботов.
//   node server/test/features.mjs
// ============================================================
import assert from 'node:assert/strict';

process.env.MURFIA_SPEED = process.env.MURFIA_SPEED || '300';
const SPEED = Number(process.env.MURFIA_SPEED);
const { RoomManager, Room } = await import('../game.js');
const { TourneyRoom } = await import('../tourney.js');
const { createMemoryStore } = await import('../db.js');
const { computeElo } = await import('../economy.js');
const { duel, judgeMany } = await import('../rps.js');
const C = await import('../../shared/constants.js');

process.on('uncaughtException', (e) => { console.error('❌ uncaughtException', e); process.exit(1); });
process.on('unhandledRejection', (e) => { console.error('❌ unhandledRejection', e); process.exit(1); });

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function waitFor(cond, ms = 8000, label = 'условие') {
  const t0 = Date.now();
  while (!cond()) {
    if (Date.now() - t0 > ms) throw new Error(`Таймаут ожидания: ${label}`);
    await sleep(5);
  }
}
const ok = (name) => console.log(`  ✅ ${name}`);
const throwsGame = (fn, re, label) => {
  try { fn(); } catch (e) {
    assert.equal(e.constructor.name, 'GameError', `${label}: ожидалась GameError, а пришло ${e}`);
    if (re) assert.match(e.message, re, label);
    return;
  }
  assert.fail(`${label}: ожидалась ошибка`);
};

// ---------- каркас ----------
const store = createMemoryStore();
const clients = new Map();
const hub = {
  emit(socketId, event, ...args) { clients.get(socketId)?.events.push({ event, args }); clients.get(socketId)?.onEvent?.(event, ...args); },
  roomsChanged() {},
};
const manager = new RoomManager({ store, hub, speed: SPEED });
let sockSeq = 0;
function human(name, coins = 0) {
  const profile = store.login({ name, avatar: C.DEFAULT_AVATAR });
  if (coins) store.addCoins(profile.id, coins);
  const socketId = `s${++sockSeq}`;
  const c = { profile: store.get(profile.id), id: profile.id, socketId, events: [], view: null };
  c.onEvent = (event, ...args) => { if (event === 'game:state' || event === 'tourney:state') c.view = args[0]; };
  clients.set(socketId, c);
  manager.sockets.set(profile.id, socketId);
  return c;
}
const attach = (c, room) => { room.connect(c.id, c.socketId); return room; };
const coins = (c) => store.get(c.id).coins;

// =============================================================
console.log('— Чистые правила и экономика');
{
  assert.equal(duel('rock', 'scissors'), 'a');
  assert.equal(duel('rock', 'paper'), 'b');
  assert.equal(duel('paper', 'paper'), 'draw');
  assert.equal(judgeMany(new Map([['a', 'rock'], ['b', 'scissors'], ['c', 'rock']])).outcome, 'result');
  assert.deepEqual(judgeMany(new Map([['a', 'rock'], ['b', 'scissors'], ['c', 'rock']])).losers, ['b']);
  assert.equal(judgeMany(new Map([['a', 'rock'], ['b', 'scissors'], ['c', 'paper']])).outcome, 'draw');
  assert.equal(judgeMany(new Map([['a', 'rock'], ['b', 'rock']])).outcome, 'draw');
  ok('КНБ: правила на двоих и на троих');

  const parts = [
    { id: 'w1', team: 'mafia', elo: 1000, human: true }, { id: 'w2', team: 'mafia', elo: 1000, human: false },
    { id: 'l1', team: 'town', elo: 1000, human: true }, { id: 'l2', team: 'town', elo: 1000, human: true },
    { id: 'l3', team: 'town', elo: 1000, human: true },
  ];
  const d = computeElo(parts, 'mafia');
  assert.ok(d.get('w1') > 0 && d.get('l1') < 0, 'победители плюс, проигравшие минус');
  assert.ok(!d.has('w2'), 'боты не получают рейтинг');
  assert.equal(d.get('w1'), 16, 'при равных средних рейтингах победа = +K/2');
  const strong = computeElo([
    { id: 'u', team: 'town', elo: 1000, human: true }, { id: 'v', team: 'mafia', elo: 1400, human: true },
  ], 'town');
  assert.ok(strong.get('u') > 16 && strong.get('v') < -16, 'победа над сильным команды даёт больше');
  assert.equal(computeElo(parts, 'draw').get('w1'), 0);
  ok('ELO: знак, боты, сила соперника');
}

console.log('— Профиль: бонус, магазин, рейтинг');
{
  const c = human('Бонус');
  const d1 = store.claimDaily(c.id, '2026-11-01');
  assert.equal(d1.bonus, C.ECONOMY.dailyBonus);
  assert.equal(store.claimDaily(c.id, '2026-11-01').bonus, 0, 'в тот же день повторно не даётся');
  assert.equal(store.claimDaily(c.id, '2026-11-02').bonus, C.ECONOMY.dailyBonus, 'на следующий день снова 100');
  assert.equal(coins(c), 200);
  ok('Ежедневный бонус: 100 мяу-коинов раз в день');

  const item = C.SHOP_ITEMS.find((i) => i.kind === 'frame');
  const poor = human('Бедняк');
  throwsGame(() => store.buy(poor.id, item.id), /Не хватает/, 'покупка без денег');
  store.addCoins(poor.id, item.price);
  const bought = store.buy(poor.id, item.id);
  assert.ok(bought.owned.includes(item.id));
  assert.equal(bought.coins, 0);
  throwsGame(() => store.buy(poor.id, item.id), /уже есть/, 'повторная покупка');
  throwsGame(() => store.equip(c.id, 'frame', item.ref), /Сначала купи/, 'надеть чужое');
  assert.equal(store.equip(poor.id, 'frame', item.ref).equipped.frame, item.ref);
  const paidAv = C.AVATARS.find((a) => a.price > 0);
  if (paidAv) throwsGame(() => store.equip(poor.id, 'avatar', paidAv.id), /Сначала купи/, 'платный аватар');
  throwsGame(() => store.buy(poor.id, 'nope:nope'), /нет/, 'несуществующий товар');
  ok('Магазин: покупка, повтор, надевание, защита от чужого');

  const a = human('Топ'); const b = human('Середняк');
  store.recordGame(a.id, { role: 'civilian', won: true, eloDelta: 40, coins: 30 });
  store.recordGame(b.id, { role: 'civilian', won: false, eloDelta: -20, coins: 10 });
  const top = store.leaderboard(10);
  assert.ok(top.findIndex((r) => r.id === a.id) < top.findIndex((r) => r.id === b.id), 'таблица по рейтингу');
  assert.equal(top[0].rank, 1);
  assert.equal(store.rowFor(a.id).elo, 1040);
  assert.ok(C.rankOf(1040).name && C.rankOf(1600).min >= C.rankOf(1040).min);
  ok('Рейтинг: лидерборд отсортирован, ранги считаются');
}

console.log('— Комнаты: пароль и настройки');
{
  const host = human('Хозяин'); const guest = human('Гость');
  const room = attach(host, manager.create(host.profile, { maxPlayers: 8, isPublic: true, password: 'sekret' }));
  assert.ok(room instanceof Room);
  throwsGame(() => manager.join(guest.profile, room.code), /закрыта паролем/, 'без пароля');
  throwsGame(() => manager.join(guest.profile, room.code, { password: 'nope' }), /Неверный пароль/, 'неверный пароль');
  attach(guest, manager.join(guest.profile, room.code, { password: 'sekret' }));
  assert.equal(room.players.size, 2);
  assert.equal(manager.list().find((r) => r.code === room.code).hasPassword, true);
  assert.equal(host.view.settings.hasPassword, true);
  assert.equal(JSON.stringify(host.view).includes('sekret'), false, 'пароль не уходит в сеть');
  ok('Пароль: без/неверный/верный, не утекает в состояние');

  throwsGame(() => room.updateSettings(guest.id, { day: 60 }), /только хозяин/, 'настройки не хозяином');
  room.updateSettings(host.id, { day: 9999, vote: 1, nightScale: 5, rpsTiebreak: false, roles: { mafia: 2, cupid: 'off', maniac: 'on' } });
  assert.equal(room.settings.day, C.ROOM_LIMITS.day[1]);
  assert.equal(room.settings.vote, C.ROOM_LIMITS.vote[0]);
  assert.equal(room.settings.nightScale, C.ROOM_LIMITS.nightScale[1]);
  assert.equal(room.settings.rpsTiebreak, false);
  assert.equal(room.dur.day, C.ROOM_LIMITS.day[1]);
  room.updateSettings(host.id, { password: null, isPublic: false });
  assert.equal(room.password, '');
  assert.equal(room.isPublic, false);
  const roles = C.buildRoleListCustom(9, { mafia: 3, doctor: 'off', detective: 'on', cupid: 'off', maniac: 'on' });
  assert.equal(roles.length, 9);
  assert.equal(roles.filter((r) => r === 'mafia' || r === 'godfather').length, 3);
  assert.ok(!roles.includes('doctor') && roles.includes('maniac') && roles.includes('civilian'));
  ok('Настройки хозяина: границы, пароль, приватность, состав ролей');
  manager.destroy(room.code);
}

console.log('— Мурфия-ТВ: ведущий');
{
  const host = human('Ведущий'); const p2 = human('Игрок2');
  const room = attach(host, manager.create(host.profile, { maxPlayers: 8, isPublic: false, mode: 'tv' }));
  attach(p2, manager.join(p2.profile, room.code));
  room.start(host.id);
  assert.equal(room.narratorId, host.id);
  assert.ok(!room.players.has(host.id), 'ведущий не играет');
  assert.ok(room.players.size >= C.MIN_PLAYERS);
  assert.ok(host.view.god, 'ведущий видит «режим бога»');
  assert.equal(p2.view.god, null, 'игрок режим бога не видит');
  assert.ok(host.view.players.every((p) => p.role), 'ведущий видит все роли');
  assert.ok(p2.view.players.filter((p) => p.role).length <= 1, 'игрок видит только свою роль');
  assert.equal(host.view.me.narrator, true);
  throwsGame(() => room.hostNext(p2.id), /только ведущий/, 'пропуск не ведущим');
  const before = room.phase;
  room.hostNext(host.id);
  assert.notEqual(room.phase === before && room.step === 'cupid', true, 'ведущий двигает партию');
  room.hostPhrase(host.id);
  room.hostAnnounce(host.id, 'Всем мур!');
  assert.ok(room.chatLog.some((m) => m.narrator && /Всем мур/.test(m.text)));
  throwsGame(() => room.hostAnnounce(p2.id, 'я тоже'), /только ведущий/, 'объявление не ведущим');
  ok('ТВ-режим: ведущий вне стола, видит всё, управляет темпом');
  manager.destroy(room.code);
}

console.log('— Дуэль КНБ при ничьей и ставки');
{
  const hs = ['Аа', 'Бб', 'Вв', 'Гг', 'Дд', 'Ее'].map((n) => human(n, 100));
  const bettorA = human('СтавкаНаА', 100); const bettorB = human('СтавкаНаБ', 100);
  const room = attach(hs[0], manager.create(hs[0].profile, { maxPlayers: 8, isPublic: false }));
  for (const c of hs.slice(1)) attach(c, manager.join(c.profile, room.code));
  room.start(hs[0].id);
  room.clearTimer(); room.bots.clear();
  attach(bettorA, manager.join(bettorA.profile, room.code)); // партия идёт → зритель
  attach(bettorB, manager.join(bettorB.profile, room.code));
  assert.ok(room.spectators.has(bettorA.id));
  // убеждаемся, что роли мирные/мафии не завершат партию слишком рано: просто проверяем логику ничьей
  room.startVote(); room.clearTimer();
  const [A, B, C1, D, E, F] = hs.map((h) => h.id);
  room.vote(C1, A); room.vote(D, A); room.vote(E, B); room.vote(F, B); room.vote(A, B); room.vote(B, A);
  room.clearTimer();
  room.endVote();
  assert.equal(room.phase, 'duel', 'ничья 3:3 → дуэль');
  assert.deepEqual([...room.duel.ids].sort(), [A, B].sort());
  assert.equal(bettorA.view.duel.bettable, true);
  assert.equal(hs[2].view.duel.bettable, true, 'не дуэлянт может ставить');
  assert.equal(hs[0].view.duel.bettable, false, 'дуэлянт на себя не ставит');
  room.rpsBet(bettorA.id, { on: A, amount: 25 });
  room.rpsBet(bettorB.id, { on: B, amount: 50 });
  assert.equal(coins(bettorA), 75); assert.equal(coins(bettorB), 50);
  throwsGame(() => room.rpsBet(bettorA.id, { on: B, amount: 10 }), /уже сделал/, 'вторая ставка');
  throwsGame(() => room.rpsBet(A, { on: B, amount: 10 }), /Дуэлянты/, 'ставка дуэлянта');
  throwsGame(() => room.rpsBet(bettorB.id, { on: A, amount: 7 }), /ставки нет|уже сделал/, 'неверная сумма');
  assert.equal(bettorA.view.duel.betsTotal, 75);
  // первый раунд: ничья, потом победа A
  room.rpsMove(A, 'rock'); room.rpsMove(B, 'rock');
  await waitFor(() => room.duel.round === 2, 4000, 'второй раунд после ничьей');
  throwsGame(() => room.rpsBet(hs[2].id, { on: A, amount: 10 }), /до первого раунда|не принимаются/, 'ставка после старта');
  throwsGame(() => room.rpsMove(C1, 'rock'), /не участвуешь/, 'ход не дуэлянта');
  room.rpsMove(A, 'paper'); room.rpsMove(B, 'rock');
  await waitFor(() => room.duel?.stage === 'done' || room.phase === 'execution' || room.phase === 'night' || room.phase === 'ended', 4000, 'конец дуэли');
  assert.equal(room.duel?.exiledId ?? B, B, 'проиграл — изгнан');
  assert.ok(!room.get(B).alive || room.phase === 'execution', 'проигравший изгнан');
  assert.equal(coins(bettorA), 75 + 50, 'угадавший получает ×2');
  assert.equal(coins(bettorB), 50, 'не угадавший теряет ставку');
  assert.ok(store.get(A).rpsWins >= 1 && store.get(B).rpsGames >= 1, 'статистика КНБ записана');
  ok('Дуэль: ничья → переигровка → изгнание проигравшего, ставки ×2, статистика');
  manager.destroy(room.code);

  // Опция выключена: ничья → никого не изгнали
  const off = ['Ж1', 'Ж2', 'Ж3', 'Ж4', 'Ж5', 'Ж6'].map((n) => human(n));
  const r2 = attach(off[0], manager.create(off[0].profile, { maxPlayers: 8, isPublic: false }));
  for (const c of off.slice(1)) attach(c, manager.join(c.profile, r2.code));
  r2.updateSettings(off[0].id, { rpsTiebreak: false });
  r2.start(off[0].id); r2.clearTimer(); r2.bots.clear(); r2.startVote(); r2.clearTimer();
  const ids = off.map((o) => o.id);
  r2.vote(ids[2], ids[0]); r2.vote(ids[3], ids[0]); r2.vote(ids[4], ids[1]); r2.vote(ids[5], ids[1]);
  r2.clearTimer(); r2.endVote();
  assert.notEqual(r2.phase, 'duel', 'при выключенной опции дуэли нет');
  ok('Опция «дуэль при ничьей» выключается хозяином');
  manager.destroy(r2.code);
}

console.log('— Разминка в лобби');
{
  const [a, b, c] = ['Р1', 'Р2', 'Р3'].map((n) => human(n));
  const room = attach(a, manager.create(a.profile, { maxPlayers: 8, isPublic: false }));
  attach(b, manager.join(b.profile, room.code)); attach(c, manager.join(c.profile, room.code));
  room.warmupToggle(a.id, true); room.warmupToggle(b.id, true);
  await waitFor(() => room.warm.round?.stage === 'pick', 3000, 'раунд разминки');
  assert.ok(a.view.warmup.joined && !c.view.warmup.joined);
  const pair = room.warm.round.pairs[0];
  assert.deepEqual([pair.a, pair.b].sort(), [a.id, b.id].sort());
  room.rpsMove(pair.a, 'rock'); room.rpsMove(pair.b, 'scissors');
  await waitFor(() => room.warm.round?.stage === 'reveal', 3000, 'вскрытие');
  assert.equal(room.warm.scores.get(pair.a), 1, 'победитель получил очко');
  assert.equal(a.view.warmup.round.reveal.outcome, pair.a === a.id ? 'win' : 'lose');
  throwsGame(() => room.rpsMove(c.id, 'rock'), /Раунд разминки|не в этом раунде/, 'не участник');
  room.warmupToggle(a.id, false); room.warmupToggle(b.id, false);
  // одиночка играет со «спарринг-котом»
  room.warmupToggle(c.id, true);
  await waitFor(() => room.warm.round?.stage === 'pick' && room.warm.round.pairs.some((p) => p.a === c.id), 4000, 'спарринг');
  assert.equal(c.view.warmup.round.opponent.virtual, true);
  room.rpsMove(c.id, 'paper');
  await waitFor(() => room.warm.round?.stage === 'reveal', 3000, 'вскрытие спарринга');
  ok('Разминка: пары, очки, спарринг-кот для одиночки');
  room.start(a.id); // старт останавливает разминку
  assert.equal(room.warm.volunteers.size, 0);
  manager.destroy(room.code);
}

console.log('— Чат: реакции и упоминания');
{
  const [a, b] = ['Чат1', 'Чат2'].map((n) => human(n));
  const room = attach(a, manager.create(a.profile, { maxPlayers: 8, isPublic: false }));
  attach(b, manager.join(b.profile, room.code));
  const m = room.chat(a.id, `привет @${b.profile.name}!`);
  assert.deepEqual(m.mentions, [b.id], 'упоминание найдено');
  const got = b.events.filter((e) => e.event === 'chat:message').pop();
  assert.deepEqual(got.args[0].mentions, [b.id]);
  throwsGame(() => room.react(b.id, m.id, '💩'), /нет такой|Такой реакции/, 'левая реакция');
  room.react(b.id, m.id, C.REACTIONS[0]);
  assert.deepEqual(m.reactions[C.REACTIONS[0]], [b.id]);
  assert.equal(b.events.filter((e) => e.event === 'chat:reaction').pop().args[0].reactions[C.REACTIONS[0]].length, 1);
  room.react(b.id, m.id, C.REACTIONS[0]);
  assert.equal(m.reactions[C.REACTIONS[0]], undefined, 'повторный клик снимает');
  ok('Реакции: ставятся, снимаются, рассылаются; @упоминания находятся');
  manager.destroy(room.code);
}

console.log('— Обучение');
{
  const c = human('Новичок');
  const room = manager.createTutorial(c.profile);
  attach(c, room); room.startTutorial();
  assert.equal(c.view.me.role, 'doctor');
  assert.equal(c.view.tutorial.step, 'reveal');
  assert.equal(room.players.size, 6);
  await waitFor(() => c.view?.tutorial?.step === 'done', 20000, 'конец обучения');
  assert.equal(store.get(c.id).tutorialDone, true);
  assert.equal(coins(c), C.ECONOMY.tutorialCoins);
  ok('Обучение: ты — доктор, партия короткая, награда выдана один раз');
  manager.destroy(room.code);
}

console.log('— КНБ-турнир');
{
  const hostC = human('ТурнирХ', 100); const viewer = human('Болельщик', 200); const poor = human('Нищий');
  throwsGame(() => manager.createTourney(poor.profile, { size: 4, fee: 20, isPublic: true }), /Не хватает/, 'нет денег на взнос');
  const t = manager.createTourney(hostC.profile, { size: 4, fee: 20, isPublic: true });
  assert.ok(t instanceof TourneyRoom);
  attach(hostC, t);
  assert.equal(coins(hostC), 80, 'взнос списан');
  const listed = manager.list().find((r) => r.code === t.code);
  assert.equal(listed.kind, 'tourney'); assert.equal(listed.fee, 20);
  throwsGame(() => manager.join(poor.profile, t.code), /Не хватает/, 'зайти без взноса');
  // болельщик заходит зрителем
  attach(viewer, manager.join(viewer.profile, t.code, { spectate: true }));
  assert.ok(t.spectators.has(viewer.id));
  throwsGame(() => t.rpsMove(viewer.id, 'rock'), /Зрители/, 'зритель не играет');
  t.start(hostC.id);
  assert.equal(t.phase, 'running');
  assert.equal(t.players.size, 4);
  assert.equal(t.matches.length, 3, 'сетка на 4: 2 + 1 матча');
  const m0 = t.matches.find((m) => m.round === 1);
  const bettable = viewer.view.matches.find((m) => m.id === m0.id);
  assert.equal(bettable.bettable, true, 'зритель может ставить до первого броска');
  const fav = m0.a;
  t.rpsBet(viewer.id, { on: fav, amount: 50, matchId: m0.id });
  assert.equal(coins(viewer), 150);
  throwsGame(() => t.rpsBet(viewer.id, { on: fav, amount: 10, matchId: m0.id }), /уже сделал|не принимаются/, 'вторая ставка');

  // человек-хозяин играет случайные ходы, пока не выбыл
  const driver = setInterval(() => {
    try {
      const v = hostC.view;
      if (v?.stage === 'pick' && v.me.matchId && !v.me.myMove) t.rpsMove(hostC.id, ['rock', 'paper', 'scissors'][Math.floor(Math.random() * 3)]);
    } catch (e) { if (e.constructor.name !== 'GameError') throw e; }
  }, 10);
  await waitFor(() => t.phase === 'ended', 30000, 'конец турнира');
  clearInterval(driver);
  assert.ok(t.championId && t.players.has(t.championId));
  const final = t.matches.find((m) => m.round === 2);
  assert.equal(final.winner, t.championId);
  assert.equal(t.players.size - [...t.players.values()].filter((p) => p.eliminated).length, 1, 'жив один чемпион');
  // деньги хозяина: был 80; если чемпион — +80 (взнос × 4), если финалист — +20
  const finalist = final.winner === final.a ? final.b : final.a;
  const expect = hostC.id === t.championId ? 80 + 80 : hostC.id === finalist ? 80 + 20 : 80;
  assert.equal(coins(hostC), expect, 'призы по месту');
  // ставка болельщика: победил фаворит → 150 + 100, иначе 150
  const m0done = t.matches.find((m) => m.id === m0.id);
  assert.equal(coins(viewer), m0done.winner === fav ? 250 : 150, 'ставка на матч рассчитана');
  assert.equal(store.get(hostC.id).rpsGames, 1);
  assert.ok(hostC.view.payout === (expect - 80));
  ok('Турнир: взнос, сетка, ставки зрителя, чемпион, призы, статистика');

  // турнир → лобби → возврат взноса при выходе
  t.rematch(hostC.id);
  assert.equal(t.phase, 'lobby');
  const bank = coins(hostC);
  t.leave(hostC.id);
  assert.ok(coins(hostC) >= bank, 'взнос за новый турнир возвращается, если вышел до старта');
  ok('Новый турнир и возврат взноса при выходе из лобби');
  manager.destroy(t.code);
}

console.log('— Умные боты: блеф и клеймы');
{
  let games = 0; let claimsTotal = 0; let fakeClaims = 0; let trueDetective = 0; let day1True = 0;
  for (let g = 0; g < 18; g++) {
    const c = human(`Бл${g}`);
    const room = attach(c, manager.create(c.profile, { maxPlayers: 12, isPublic: false }));
    while (room.players.size < 12) room.spawnBot();
    room.start(c.id);
    // человек — на автопилоте: роль у него тоже пойдёт в дело
    room.get(c.id).autopilot = true;
    const day1Claims = [];
    const watch = setInterval(() => { for (const [id, cl] of room.claims) if (cl.role === 'detective' && !cl.fake && !cl.threat && cl.day <= 1) day1Claims.push(id); }, 5);
    await waitFor(() => room.phase === 'ended', 60000, `партия ${g}`);
    clearInterval(watch);
    games++;
    claimsTotal += room.claims.size;
    for (const cl of room.claims.values()) { if (cl.fake) fakeClaims++; if (cl.role === 'detective' && !cl.fake) trueDetective++; }
    day1Claims.forEach(() => day1True++);
    manager.destroy(room.code);
  }
  assert.ok(fakeClaims > 0, `мафия-боты должны блефовать (клеймов ${claimsTotal}, из них ложных ${fakeClaims})`);
  assert.equal(day1True, 0, 'настоящий детектив не раскрывается в первый день без угрозы');
  ok(`Боты: за ${games} партий клеймов ${claimsTotal}, из них блеф мафии ${fakeClaims}, детектив раскрылся ${trueDetective}, в 1-й день — ${day1True}`);
}

{
  console.log('— Стикеры и секретная консоль');
  const store = await createMemoryStore();
  const mgr = new RoomManager({ store, hub: { emit() {}, roomsChanged() {} } });
  const prof = store.login({ name: 'Тестер', avatar: 'siamese' });
  const { runCheat, MAX_CHEAT_COINS } = await import('../cheats.js');
  const before = store.get(prof.id).coins;
  const r1 = runCheat(store, prof.id, '/Monakhov, give me some money 500');
  assert.equal(store.get(prof.id).coins, before + 500);
  assert.match(r1.message, /500/);
  runCheat(store, prof.id, '  /monakhov,   GIVE me some MONEY   25 ');
  assert.equal(store.get(prof.id).coins, before + 525);
  assert.equal(runCheat(store, prof.id, '/IVAN EMPEROR').effect, 'emperor');
  assert.equal(runCheat(store, prof.id, 'ivan emperor').effect, 'emperor');
  assert.throws(() => runCheat(store, prof.id, '/Monakhov, give me some money ' + (MAX_CHEAT_COINS + 1)), /жадно/);
  assert.throws(() => runCheat(store, prof.id, '/Monakhov, give me some money 0'), /больше нуля/);
  assert.throws(() => runCheat(store, prof.id, '/hack'), /Неизвестная/);
  process.env.MURFIA_CHEATS = '0';
  assert.throws(() => runCheat(store, prof.id, '/IVAN EMPEROR'), /отключена/);
  delete process.env.MURFIA_CHEATS;
  const tokenOnly = store.login({ name: 'Вернувшийся', avatar: 'siamese' });
  assert.ok(store.hasToken(tokenOnly.token) && !store.hasToken('нет-такого'));
  assert.equal(store.login({ token: tokenOnly.token, name: 'x', avatar: 'siamese' }).id, tokenOnly.id);
  ok('Вход по коду восстановления: токен находит прежний профиль, неверный код не найден');
  ok('Читы: монеты начисляются, регистр/пробелы не важны, лимит, неизвестные команды и отключение');

  const room = mgr.create(store.get(prof.id), { maxPlayers: 6, isPublic: false });
  room.chat(prof.id, '', 'love');
  const last = room.chatLog[room.chatLog.length - 1];
  assert.equal(last.sticker, 'love');
  await sleep(room.ms(0.6) + 20);
  assert.throws(() => room.chat(prof.id, '', 'nope'), /нет/);
  assert.ok(C.STICKERS.length === 8);
  ok('Стикеры: отправляются в чат комнаты, неизвестный id отклоняется');
}

{
  console.log('— Голосовой чат: сигнальный сервер');
  const { VoiceHub } = await import('../voice.js');
  const got = [];
  const vh = new VoiceHub((to, ev, payload) => got.push({ to, ev, payload }));
  assert.deepEqual(vh.join('R1', 'a'), []);
  assert.deepEqual(vh.join('R1', 'b'), ['a']);
  assert.ok(got.some((g) => g.to === 'a' && g.ev === 'voice:peer' && g.payload.id === 'b' && g.payload.joined));
  vh.join('R2', 'x');
  vh.signal('b', 'a', { type: 'offer', sdp: 'v=0' });
  assert.ok(got.some((g) => g.to === 'a' && g.ev === 'voice:signal' && g.payload.from === 'b'));
  assert.throws(() => vh.signal('b', 'x', { type: 'offer' }), /нет в голосовом/);
  assert.throws(() => vh.signal('b', 'a', null), /Пустой/);
  vh.leave('b');
  assert.ok(got.some((g) => g.to === 'a' && g.payload.id === 'b' && g.payload.joined === false));
  assert.throws(() => vh.signal('b', 'a', { type: 'x' }));
  vh.closeRoom('R1');
  assert.deepEqual(vh.members('R1'), []);
  for (let i = 0; i < C.MAX_PLAYERS + 5 && vh.members('R3').length < 12; i++) vh.join('R3', 'p' + i);
  assert.throws(() => vh.join('R3', 'extra'), /нет мест/);
  ok('Голос: вход/выход, пересылка только внутри комнаты, лимит участников');
}

console.log('\n✅ Все проверки новых механик пройдены');
process.exit(0);
