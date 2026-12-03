// ============================================================
// Типы Socket.IO-протокола «МУР-ФИЯ».
// Импортируются клиентом (TypeScript) и используются сервером через JSDoc.
// ============================================================

export type Role = 'civilian' | 'mafia' | 'godfather' | 'doctor' | 'detective' | 'cupid' | 'maniac';
export type Team = 'town' | 'mafia' | 'maniac';
export type Winner = Team | 'draw';

/** Фазы партии */
export type Phase =
  | 'lobby'      // ожидание игроков
  | 'reveal'     // показ роли
  | 'night'      // ночь (роли просыпаются по очереди)
  | 'morning'    // утро: объявление жертв
  | 'day'        // дневное обсуждение
  | 'vote'       // голосование
  | 'duel'       // дуэль КНБ при ничьей в голосовании
  | 'execution'  // изгнание
  | 'ended';     // итоги

/** Шаги ночи (в порядке пробуждения) */
export type NightStep = 'cupid' | 'mafia' | 'maniac' | 'doctor' | 'detective';

export type ChatChannel = 'day' | 'mafia' | 'ghost' | 'system';
export type ActionKind = 'pick' | 'pick2';
export type CheckResult = 'mafia' | 'civilian';

export type RpsMove = 'rock' | 'scissors' | 'paper';
export type Tri = 'auto' | 'on' | 'off';
export type RoomMode = 'classic' | 'tv';

/** Настройки комнаты (задаёт хозяин в лобби) */
export interface RoomSettings {
  mode: RoomMode;
  rpsTiebreak: boolean;
  bets: boolean;
  day: number;
  vote: number;
  nightScale: number;
  roles: { mafia: number; doctor: Tri; detective: Tri; cupid: Tri; maniac: Tri };
}

export interface Equipped {
  frame: string;
  roleSkin: string;
  rpsSkin: string;
}

export interface Profile {
  id: string;
  name: string;
  avatar: string;
  games: number;
  wins: number;
  achievements: string[];
  /** Мяу-коины */
  coins: number;
  /** Рейтинг ELO */
  elo: number;
  /** Купленные товары магазина (вида «avatar:boss») */
  owned: string[];
  equipped: Equipped;
  tutorialDone: boolean;
  rpsWins: number;
  rpsGames: number;
  /** Секретный токен — приходит только владельцу при входе */
  token?: string;
}

export interface LeaderRow {
  rank: number;
  id: string;
  name: string;
  avatar: string;
  frame: string;
  elo: number;
  games: number;
  wins: number;
}

export interface PublicPlayer {
  id: string;
  name: string;
  avatar: string;
  alive: boolean;
  connected: boolean;
  isBot: boolean;
  isHost: boolean;
  frame: string;
  /** Рейтинг (только у людей) */
  elo?: number;
  /** Роль видна: себе, сообщникам-мафии, мёртвым и всем после игры */
  role?: Role;
  /** Сколько «лапок» над головой (голоса против) */
  votes: number;
  /** Кого выбрал (видно всем в фазу голосования). null = воздержался */
  votedFor?: string | null;
}

export interface MeView {
  id: string;
  role: Role | null;
  team: Team | null;
  alive: boolean;
  /** Сообщники по банде (id) */
  mates: string[];
  /** Возлюбленный (id) */
  lover: string | null;
  /** Можно ли прямо сейчас сделать ночное действие */
  canAct: boolean;
  acted: boolean;
  actionKind: ActionKind | null;
  /** Допустимые цели ночного действия */
  targets: string[];
  /** Голоса мафии (voterId → targetId), видны только банде */
  mafiaVotes: Record<string, string>;
  investigations: { id: string; result: CheckResult }[];
  /** Мой голос: undefined = ещё не голосовал, null = воздержался */
  myVote: string | null | undefined;
  skippedDay: boolean;
  /** Зритель (не играет) */
  spectator: boolean;
  /** Ведущий в режиме «Мурфия-ТВ» (видит все роли) */
  narrator: boolean;
}

export interface DuelReveal {
  round: number;
  moves: Record<string, RpsMove>;
  outcome: 'draw' | 'result';
  /** Кто спасён в этом раунде (при outcome = result) */
  safe: string[];
  /** Кто остаётся в опасности */
  pool: string[];
  /** Кто не успел и сыграл случайно */
  auto: string[];
}

export interface DuelView {
  ids: string[];
  pool: string[];
  round: number;
  stage: 'pick' | 'reveal' | 'done';
  picked: string[];
  myMove: RpsMove | null;
  reveal: DuelReveal | null;
  /** Можно ли поставить мяу-коины (ровно два дуэлянта, я не дуэлянт) */
  bettable: boolean;
  myBet: { on: string; amount: number } | null;
  betsTotal: number;
  betsCount: number;
  exiledId: string | null;
}

export interface WarmupView {
  joined: boolean;
  volunteers: string[];
  scores: Record<string, number>;
  round: {
    no: number;
    stage: 'pick' | 'reveal';
    endsAt: number;
    opponent: { id: string; name: string; avatar: string; virtual: boolean } | null;
    myMove: RpsMove | null;
    reveal: { my: RpsMove; opp: RpsMove; outcome: 'win' | 'lose' | 'draw' } | null;
  } | null;
}

export interface GodView {
  mafiaVotes: Record<string, string>;
  maniac: string | null;
  doctor: string | null;
  detective: string | null;
  lovers: [string, string][];
}

export interface PublicSettings extends RoomSettings {
  hasPassword: boolean;
}

export interface GameView {
  kind: 'game';
  code: string;
  phase: Phase;
  day: number;
  night: number;
  step: NightStep | null;
  stepActive: boolean;
  nightHint: string | null;
  phaseEndsAt: number | null;
  serverNow: number;
  maxPlayers: number;
  isPublic: boolean;
  settings: PublicSettings;
  hostId: string;
  /** Ведущий («Мурфия-ТВ»), он не входит в players */
  narrator: { id: string; name: string; avatar: string; frame: string } | null;
  spectators: { id: string; name: string; avatar: string; frame: string }[];
  players: PublicPlayer[];
  me: MeView;
  winner: Winner | null;
  winners: string[];
  duel: DuelView | null;
  warmup: WarmupView | null;
  /** Обучение: ключ подсказки */
  tutorial: { step: string; saved?: boolean | null; reward?: number } | null;
  /** Режим бога — только у ведущего */
  god: GodView | null;
  /** Изменение рейтинга после партии (только для меня, в фазе ended) */
  result: { eloDelta: number; elo: number; coins: number } | null;
}

export interface ChatMessage {
  id: number;
  channel: ChatChannel;
  from?: { id: string; name: string; avatar: string };
  text: string;
  ts: number;
  /** Адресат (для личных системных сообщений) */
  to?: string;
  /** Сообщение состоит только из «мяу» */
  meow?: boolean;
  /** Реакции: эмодзи → id поставивших */
  reactions?: Record<string, string[]>;
  /** Кого упомянули через @ник */
  mentions?: string[];
  /** Сообщение ведущего */
  narrator?: boolean;
  /** Стикер-котик (id из STICKERS) */
  sticker?: string;
}

export interface RoomSummary {
  kind: 'game' | 'tourney';
  code: string;
  hostName: string;
  hostAvatar: string;
  players: number;
  maxPlayers: number;
  hasPassword: boolean;
  mode: RoomMode;
  /** Взнос в мяу-коинах (турнир) */
  fee?: number;
  /** Идёт ли партия (в неё можно зайти только зрителем) */
  running: boolean;
}

/** КНБ-турнир */
export interface TourneyPlayer {
  id: string;
  name: string;
  avatar: string;
  frame: string;
  isBot: boolean;
  connected: boolean;
  isHost: boolean;
  eliminated: boolean;
}

export interface TourneyMatch {
  id: string;
  round: number;
  a: string | null;
  b: string | null;
  wins: [number, number];
  winner: string | null;
  picked: [boolean, boolean];
  last: { a: RpsMove; b: RpsMove; outcome: 'a' | 'b' | 'draw' } | null;
  betsTotal: number;
  myBet: { on: string; amount: number } | null;
  bettable: boolean;
}

export interface TourneyView {
  kind: 'tourney';
  code: string;
  phase: 'lobby' | 'running' | 'ended';
  hostId: string;
  isPublic: boolean;
  hasPassword: boolean;
  size: 4 | 8;
  fee: number;
  prize: number;
  players: TourneyPlayer[];
  round: number;
  roundName: string;
  stage: 'idle' | 'pick' | 'reveal';
  endsAt: number | null;
  serverNow: number;
  matches: TourneyMatch[];
  me: { id: string; spectator: boolean; eliminated: boolean; matchId: string | null; myMove: RpsMove | null };
  championId: string | null;
  payout: number;
}

export interface DeathInfo {
  id: string;
  name: string;
  avatar: string;
  role: Role;
  cause: 'night' | 'love' | 'exile';
}

export type GameEvent =
  | { kind: 'phase'; phase: Phase; text: string }
  | { kind: 'morning'; deaths: DeathInfo[]; saved: boolean }
  | { kind: 'execution'; player: DeathInfo | null; votes: Record<string, number> }
  | { kind: 'detective'; targetId: string; result: CheckResult }
  | { kind: 'love'; withId: string }
  | { kind: 'duel'; reveal: DuelReveal }
  | { kind: 'duelEnd'; exiledId: string; payout: number }
  | { kind: 'mention'; from: string }
  | { kind: 'gameover'; winner: Winner };

export type Ack<T = object> = ({ ok: true } & T) | { ok: false; error: string };

export interface CreateRoomOpts {
  maxPlayers: number;
  isPublic: boolean;
  password?: string;
  mode?: RoomMode;
}

export interface ClientToServerEvents {
  'profile:login': (
    p: { token?: string; name: string; avatar: string; restore?: boolean },
    ack: (r: Ack<{ profile: Profile; roomCode: string | null; dailyBonus: number }>) => void,
  ) => void;
  'profile:update': (p: { name: string; avatar: string }, ack: (r: Ack<{ profile: Profile }>) => void) => void;
  'shop:buy': (p: { itemId: string }, ack: (r: Ack<{ profile: Profile }>) => void) => void;
  'shop:equip': (
    p: { slot: 'avatar' | 'frame' | 'roleSkin' | 'rpsSkin'; ref: string },
    ack: (r: Ack<{ profile: Profile }>) => void,
  ) => void;
  'leaderboard:get': (ack: (r: Ack<{ top: LeaderRow[]; me: LeaderRow | null }>) => void) => void;
  'rooms:list': (ack: (r: Ack<{ rooms: RoomSummary[] }>) => void) => void;
  'room:create': (p: CreateRoomOpts, ack: (r: Ack<{ code: string }>) => void) => void;
  'room:join': (p: { code: string; password?: string; spectate?: boolean }, ack: (r: Ack<{ code: string }>) => void) => void;
  'room:quick': (ack: (r: Ack<{ code: string }>) => void) => void;
  'room:settings': (p: { patch: Partial<RoomSettings> & { isPublic?: boolean; password?: string | null } }, ack?: (r: Ack) => void) => void;
  'room:leave': () => void;
  'room:addBot': (ack?: (r: Ack) => void) => void;
  'room:kickBot': (p: { botId: string }, ack?: (r: Ack) => void) => void;
  'room:start': (ack?: (r: Ack) => void) => void;
  'room:rematch': (ack?: (r: Ack) => void) => void;
  'tutorial:start': (ack: (r: Ack<{ code: string }>) => void) => void;
  'tourney:create': (p: { size: 4 | 8; fee: number; isPublic: boolean; password?: string }, ack: (r: Ack<{ code: string }>) => void) => void;
  'chat:send': (p: { text: string; sticker?: string }, ack?: (r: Ack) => void) => void;
  'chat:react': (p: { id: number; emoji: string }, ack?: (r: Ack) => void) => void;
  'vote:cast': (p: { targetId: string | null }, ack?: (r: Ack) => void) => void;
  'night:action': (p: { targetId: string; targetId2?: string }, ack?: (r: Ack) => void) => void;
  'day:skip': (ack?: (r: Ack) => void) => void;
  /** Ход в КНБ: дуэль при ничьей, разминка в лобби или матч турнира */
  'rps:move': (p: { move: RpsMove }, ack?: (r: Ack) => void) => void;
  'rps:bet': (p: { on: string; amount: number; matchId?: string }, ack?: (r: Ack<{ profile: Profile }>) => void) => void;
  'warmup:toggle': (p: { on: boolean }, ack?: (r: Ack) => void) => void;
  'host:next': (ack?: (r: Ack) => void) => void;
  'host:announce': (p: { text: string }, ack?: (r: Ack) => void) => void;
  'host:phrase': (ack?: (r: Ack) => void) => void;
  /** Голосовой чат (WebRTC): вход в канал комнаты, выход, пересылка сигналов */
  'cheat:run': (p: { cmd: string }, ack: (r: Ack<{ message: string; effect?: 'emperor'; coins?: number }>) => void) => void;
  'voice:join': (ack: (r: Ack<{ peers: string[] }>) => void) => void;
  'voice:leave': (ack?: (r: Ack) => void) => void;
  'voice:signal': (p: { to: string; data: VoiceSignal }, ack?: (r: Ack) => void) => void;
}

export type VoiceSignal =
  | { type: 'offer' | 'answer'; sdp: string }
  | { type: 'ice'; candidate: unknown };

export interface ServerToClientEvents {
  'rooms:list': (rooms: RoomSummary[]) => void;
  'game:state': (view: GameView) => void;
  'tourney:state': (view: TourneyView) => void;
  'chat:message': (msg: ChatMessage) => void;
  'chat:history': (msgs: ChatMessage[]) => void;
  'chat:reaction': (p: { id: number; reactions: Record<string, string[]> }) => void;
  'game:event': (e: GameEvent) => void;
  'profile:update': (p: Profile, unlocked: string[]) => void;
  'room:closed': (reason: string) => void;
  'voice:peer': (p: { id: string; joined: boolean }) => void;
  'voice:signal': (p: { from: string; data: VoiceSignal }) => void;
}
