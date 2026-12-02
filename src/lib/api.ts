// Типизированные обёртки над событиями «клиент → сервер» с промисами и таймаутом.
import { socket } from './socket';
import type {
  Ack, CreateRoomOpts, LeaderRow, Profile, RoomSettings, RoomSummary, RpsMove, VoiceSignal,
} from '../../shared/types';

type RawEmitter = { emit: (event: string, ...args: unknown[]) => void };

function call<T extends object = object>(event: string, payload?: unknown): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('Сервер не ответил, мяу 🙀')), 8000);
    const cb = (r: Ack<T>) => {
      clearTimeout(timer);
      if (r.ok) resolve(r as unknown as T);
      else reject(new Error(r.error));
    };
    const args = payload === undefined ? [cb] : [payload, cb];
    (socket as unknown as RawEmitter).emit(event, ...args);
  });
}

export type RoomSettingsPatch = Partial<RoomSettings> & { isPublic?: boolean; password?: string | null; maxPlayers?: number };

export const api = {
  // профиль, магазин, рейтинг
  login: (p: { token?: string; name: string; avatar: string; restore?: boolean }) =>
    call<{ profile: Profile; roomCode: string | null; dailyBonus: number }>('profile:login', p),
  updateProfile: (p: { name: string; avatar: string }) => call<{ profile: Profile }>('profile:update', p),
  buy: (itemId: string) => call<{ profile: Profile }>('shop:buy', { itemId }),
  equip: (slot: 'avatar' | 'frame' | 'roleSkin' | 'rpsSkin', ref: string) => call<{ profile: Profile }>('shop:equip', { slot, ref }),
  leaderboard: () => call<{ top: LeaderRow[]; me: LeaderRow | null }>('leaderboard:get'),

  // комнаты
  listRooms: () => call<{ rooms: RoomSummary[] }>('rooms:list'),
  createRoom: (opts: CreateRoomOpts) => call<{ code: string }>('room:create', opts),
  joinRoom: (code: string, password?: string, spectate?: boolean) => call<{ code: string }>('room:join', { code, password, spectate }),
  quickGame: () => call<{ code: string }>('room:quick'),
  updateSettings: (patch: RoomSettingsPatch) => call('room:settings', { patch }),
  leaveRoom: () => socket.emit('room:leave'),
  addBot: () => call('room:addBot'),
  kickBot: (botId: string) => call('room:kickBot', { botId }),
  start: () => call('room:start'),
  rematch: () => call('room:rematch'),

  // обучение и турнир
  startTutorial: () => call<{ code: string }>('tutorial:start'),
  createTourney: (p: { size: 4 | 8; fee: number; isPublic: boolean; password?: string }) => call<{ code: string }>('tourney:create', p),

  // чат
  chat: (text: string) => call('chat:send', { text }),
  sticker: (sticker: string) => call('chat:send', { text: '', sticker }),
  cheat: (cmd: string) => call<{ message: string; effect?: 'emperor'; coins?: number }>('cheat:run', { cmd }),
  react: (id: number, emoji: string) => call('chat:react', { id, emoji }),

  // игра
  vote: (targetId: string | null) => call('vote:cast', { targetId }),
  night: (targetId: string, targetId2?: string) => call('night:action', { targetId, targetId2 }),
  skipDay: () => call('day:skip'),

  // КНБ: дуэль при ничьей, разминка в лобби, матч турнира
  rpsMove: (move: RpsMove) => call('rps:move', { move }),
  rpsBet: (p: { on: string; amount: number; matchId?: string }) => call<{ profile: Profile }>('rps:bet', p),
  warmup: (on: boolean) => call('warmup:toggle', { on }),

  // ведущий «Мурфия-ТВ»
  hostNext: () => call('host:next'),
  hostAnnounce: (text: string) => call('host:announce', { text }),
  hostPhrase: () => call('host:phrase'),

  // голосовой чат
  voiceJoin: () => call<{ peers: string[] }>('voice:join'),
  voiceLeave: () => socket.emit('voice:leave'),
  voiceSignal: (to: string, data: VoiceSignal) => socket.emit('voice:signal', { to, data }),
};
