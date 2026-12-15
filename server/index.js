// ============================================================
// 🐾 МУР-ФИЯ: Кошачьи Разборки — сервер (Express + Socket.IO)
// Запуск: npm run dev (разработка) или npm run build && npm start (прод)
// ============================================================
import express from 'express';
import { createServer } from 'node:http';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { Server } from 'socket.io';

import { openStore, cleanName } from './db.js';
import { Room, RoomManager, GameError } from './game.js';
import { VoiceHub } from './voice.js';
import { runCheat } from './cheats.js';
import { AVATAR_IDS, DEFAULT_AVATAR } from '../shared/constants.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT) || 3001;
const DIST = join(__dirname, '..', 'dist');

const app = express();
const httpServer = createServer(app);
const APP_VERSION =
  process.env.APP_VERSION ||
  process.env.IMAGE_TAG ||
  process.env.RENDER_GIT_COMMIT ||
  process.env.GITHUB_SHA ||
  'dev';
const startTime = Date.now();

const metrics = {
  httpRequestsTotal: 0,
  httpErrorsTotal: 0,
  socketErrorsTotal: 0,
  responseTimesMs: [],
};

app.use((req, res, next) => {
  const start = performance.now();
  res.on('finish', () => {
    const duration = performance.now() - start;
    metrics.httpRequestsTotal += 1;
    if (res.statusCode >= 400) {
      metrics.httpErrorsTotal += 1;
    }
    metrics.responseTimesMs.push(duration);
    if (metrics.responseTimesMs.length > 100) {
      metrics.responseTimesMs.shift();
    }
  });
  next();
});

if (existsSync(DIST)) {
  app.use(express.static(DIST));
}

/** @type {import('socket.io').Server<import('../shared/types').ClientToServerEvents, import('../shared/types').ServerToClientEvents>} */
const io = new Server(httpServer, {
  cors: { origin: true },        // в dev клиент на другом порту (Vite)
  pingInterval: 10_000,
  pingTimeout: 15_000,
});

const store = await openStore(process.env.MURFIA_DB || join(__dirname, '..', 'data', 'murfia.db'));

// Хаб — мост между игровым ядром и сокетами
const hub = {
  emit: (socketId, event, ...args) => io.to(socketId).emit(event, ...args),
  roomClosed: (code) => voice.closeRoom(code),
  roomsChanged: (() => {
    let t = null;
    return () => {
      if (t) return;
      t = setTimeout(() => { t = null; io.emit('rooms:list', manager.list()); }, 150); // небольшой дебаунс
    };
  })(),
};
const manager = new RoomManager({ store, hub });
const voice = new VoiceHub((pid, event, payload) => {
  const sid = manager.sockets.get(pid);
  if (sid) io.to(sid).emit(event, payload);
});

// ---------------- HTTP ----------------
app.get('/health', (req, res) => {
  const times = metrics.responseTimesMs;
  const avgLatencyMs = times.length
    ? Number((times.reduce((a, b) => a + b, 0) / times.length).toFixed(2))
    : 0;
  const errorRate = metrics.httpRequestsTotal > 0
    ? Number(((metrics.httpErrorsTotal / metrics.httpRequestsTotal) * 100).toFixed(2))
    : 0;

  res.json({
    ok: true,
    version: APP_VERSION,
    uptimeSec: Math.floor((Date.now() - startTime) / 1000),
    rooms: typeof manager?.rooms?.size === 'number' ? manager.rooms.size : (manager?.list?.().length ?? 0),
    db: 'sqlite',
    metrics: {
      requestsTotal: metrics.httpRequestsTotal,
      errorsTotal: metrics.httpErrorsTotal + metrics.socketErrorsTotal,
      errorRatePercent: errorRate,
      avgResponseTimeMs: avgLatencyMs,
    },
  });
});

if (existsSync(DIST)) {
  app.get('*', (req, res, next) => {
    if (req.path === '/health' || req.path.startsWith('/socket.io')) return next();
    const indexHtml = join(DIST, 'index.html');
    if (existsSync(indexHtml)) {
      return res.sendFile(indexHtml);
    }
    return next();
  });
}

// ---------------- Socket.IO ----------------
/** Обёртка обработчика: ловит ошибки и отвечает через ack, ничего не роняя */
const handle = (socket, fn) => (...args) => {
  const ack = typeof args[args.length - 1] === 'function' ? args[args.length - 1] : null;
  try {
    const res = fn(...args.filter((a) => typeof a !== 'function')) || {};
    ack?.({ ok: true, ...res });
  } catch (err) {
    metrics.socketErrorsTotal += 1;
    if (!(err instanceof GameError)) console.error('Ошибка обработчика:', err);
    ack?.({ ok: false, error: err instanceof GameError ? err.message : 'Мяу?! Что-то пошло не так 🙀' });
  }
};

io.on('connection', (socket) => {
  /** Профиль и комната текущего сокета */
  const me = () => {
    const id = socket.data.profileId;
    if (!id) throw new GameError('Сначала представься, котик 🐾');
    return id;
  };
  const anyRoom = () => {
    const r = manager.roomOf(me());
    if (!r) throw new GameError('Ты не в комнате');
    return r;
  };
  /** Комната «Мафии» (не турнир) */
  const room = () => {
    const r = anyRoom();
    if (!(r instanceof Room)) throw new GameError('В турнире этого нет: здесь только лапки 🐾');
    return r;
  };

  // Вход / регистрация (по токену из localStorage — это и есть реконнект)
  socket.on('profile:login', handle(socket, ({ token, name, avatar, restore } = {}) => {
    // «Войти по коду»: чужой/неверный код не должен молча создавать нового кота
    if (restore && !store.hasToken(token)) throw new GameError('Код восстановления не найден. Проверь, что скопировал его целиком 🐾');
    const av = AVATAR_IDS.includes(avatar) ? avatar : DEFAULT_AVATAR;
    let profile = store.login({ token, name: cleanName(name), avatar: av });
    socket.data.profileId = profile.id;
    manager.sockets.set(profile.id, socket.id);
    // ежедневный бонус: раз в день 100 мяу-коинов
    const daily = store.claimDaily(profile.id);
    if (daily.bonus) profile = { ...store.get(profile.id), token: profile.token };
    const r = manager.roomOf(profile.id);
    if (r) r.connect(profile.id, socket.id); // вернулся в свою партию
    return { profile, roomCode: r?.code ?? null, dailyBonus: daily.bonus };
  }));

  socket.on('profile:update', handle(socket, ({ name, avatar } = {}) => ({
    profile: store.update(me(), { name: cleanName(name), avatar }),
  })));

  // ---- магазин и рейтинг ----
  socket.on('shop:buy', handle(socket, ({ itemId } = {}) => ({ profile: store.buy(me(), String(itemId)) })));
  socket.on('shop:equip', handle(socket, ({ slot, ref } = {}) => ({ profile: store.equip(me(), String(slot), String(ref)) })));
  socket.on('leaderboard:get', handle(socket, () => ({ top: store.leaderboard(50), me: store.rowFor(me()) })));

  // ---- комнаты ----
  socket.on('rooms:list', handle(socket, () => ({ rooms: manager.list() })));

  socket.on('room:create', handle(socket, ({ maxPlayers, isPublic, password, mode } = {}) => {
    const profile = store.get(me());
    const r = manager.create(profile, { maxPlayers: Number(maxPlayers), isPublic: !!isPublic, password, mode });
    r.connect(profile.id, socket.id);
    return { code: r.code };
  }));

  socket.on('room:join', handle(socket, ({ code, password, spectate } = {}) => {
    const profile = store.get(me());
    const r = manager.join(profile, code, { password, spectate: !!spectate });
    r.connect(profile.id, socket.id);
    r.broadcast();
    return { code: r.code };
  }));

  socket.on('room:quick', handle(socket, () => {
    const profile = store.get(me());
    const r = manager.quick(profile);
    r.connect(profile.id, socket.id);
    r.broadcast();
    return { code: r.code };
  }));

  socket.on('room:settings', handle(socket, ({ patch } = {}) => { anyRoom().updateSettings(me(), patch || {}); }));
  socket.on('room:leave', handle(socket, () => { voice.leave(me()); manager.roomOf(me())?.leave(me()); }));
  socket.on('room:addBot', handle(socket, () => { anyRoom().addBot(me()); }));
  socket.on('room:kickBot', handle(socket, ({ botId } = {}) => { anyRoom().kickBot(me(), botId); }));
  socket.on('room:start', handle(socket, () => { anyRoom().start(me()); }));
  socket.on('room:rematch', handle(socket, () => { anyRoom().rematch(me()); }));

  // ---- обучение и турнир ----
  socket.on('tutorial:start', handle(socket, () => {
    const profile = store.get(me());
    const r = manager.createTutorial(profile);
    r.connect(profile.id, socket.id);
    r.startTutorial();
    return { code: r.code };
  }));

  socket.on('tourney:create', handle(socket, ({ size, fee, isPublic, password } = {}) => {
    const profile = store.get(me());
    const r = manager.createTourney(profile, { size: Number(size), fee: Number(fee), isPublic: !!isPublic, password });
    r.connect(profile.id, socket.id);
    return { code: r.code };
  }));

  // ---- чат и реакции ----
  socket.on('chat:send', handle(socket, ({ text, sticker } = {}) => { anyRoom().chat(me(), text, sticker ? String(sticker) : null); }));
  // Секретная консоль (читы): открывается на клиенте сочетанием клавиш
  socket.on('cheat:run', handle(socket, ({ cmd } = {}) => {
    const res = runCheat(store, me(), cmd);
    manager.pushProfile(me());
    return res;
  }));
  socket.on('chat:react', handle(socket, ({ id, emoji } = {}) => { anyRoom().react(me(), Number(id), String(emoji)); }));

  // ---- игра ----
  socket.on('vote:cast', handle(socket, ({ targetId } = {}) => { room().vote(me(), targetId ?? null); }));
  socket.on('night:action', handle(socket, ({ targetId, targetId2 } = {}) => { room().nightAction(me(), { targetId, targetId2 }); }));
  socket.on('day:skip', handle(socket, () => { room().skipDay(me()); }));

  // ---- КНБ: дуэль, разминка, турнир ----
  socket.on('rps:move', handle(socket, ({ move } = {}) => { anyRoom().rpsMove(me(), move); }));
  socket.on('rps:bet', handle(socket, ({ on, amount, matchId } = {}) => anyRoom().rpsBet(me(), { on, amount, matchId })));
  socket.on('warmup:toggle', handle(socket, ({ on } = {}) => { room().warmupToggle(me(), !!on); }));

  // ---- ведущий «Мурфия-ТВ» ----
  socket.on('host:next', handle(socket, () => { room().hostNext(me()); }));
  socket.on('host:announce', handle(socket, ({ text } = {}) => { room().hostAnnounce(me(), text); }));
  // Голосовой чат (WebRTC): сервер только пересылает сигналы
  socket.on('voice:join', handle(socket, () => ({ peers: voice.join(anyRoom().code, me()) })));
  socket.on('voice:leave', handle(socket, () => { voice.leave(me()); }));
  socket.on('voice:signal', handle(socket, ({ to, data } = {}) => { voice.signal(me(), String(to), data); }));
  socket.on('host:phrase', handle(socket, () => { room().hostPhrase(me()); }));

  socket.on('disconnect', () => {
    const id = socket.data.profileId;
    if (!id) return;
    if (manager.sockets.get(id) === socket.id) { manager.sockets.delete(id); voice.leave(id); }
    manager.roomOf(id)?.disconnect(id, socket.id);
  });

  socket.emit('rooms:list', manager.list());
});

httpServer.listen(PORT, () => {
  console.log(`🐾 МУР-ФИЯ слушает порт ${PORT}${existsSync(DIST) ? ' (раздаёт собранный клиент)' : ' (клиент — через Vite, npm run dev)'}`);
});

// Аккуратное завершение
const shutdown = () => { manager.shutdown(); io.close(); httpServer.close(() => process.exit(0)); setTimeout(() => process.exit(0), 1500).unref(); };
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);