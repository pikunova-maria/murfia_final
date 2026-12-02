import type { Role, RoomSettings, RpsMove, Team, Winner } from './types';

export const MIN_PLAYERS: number;
export const MAX_PLAYERS: number;
export const ROLES: Role[];
export const ROLE_META: Record<Role, { name: string; emoji: string; team: Team; desc: string }>;
export const ROLE_CARD: Record<Role, { subtitle: string; perks: string[] }>;
export const TEAM_GOAL: Record<Team, string>;
export const TEAM_META: Record<Winner, { name: string; emoji: string }>;
export interface Avatar { id: string; breed: string; price: number }
export const AVATARS: Avatar[];
export const AVATAR_IDS: string[];
export const FREE_AVATAR_IDS: string[];
export const DEFAULT_AVATAR: string;
export interface Frame { id: string; name: string; price: number; bg: string; glow: string | null }
export const FRAMES: Frame[];
export const DEFAULT_FRAME: string;
export interface RoleSkin { id: string; name: string; price: number; border: string; filter: string; bg: string }
export const ROLE_SKINS: RoleSkin[];
export const DEFAULT_ROLE_SKIN: string;
export interface RpsSkin { id: string; name: string; price: number }
export const RPS_SKINS: RpsSkin[];
export const DEFAULT_RPS_SKIN: string;
export const RPS_MOVES: RpsMove[];
export const RPS_NAMES: Record<RpsMove, string>;
export const RPS_BEATS: Record<RpsMove, RpsMove>;
export type ItemKind = 'avatar' | 'frame' | 'roleSkin' | 'rpsSkin';
export interface ShopItem { id: string; kind: ItemKind; ref: string; name: string; price: number }
export function itemId(kind: ItemKind, ref: string): string;
export const SHOP_ITEMS: ShopItem[];
export const ECONOMY: { dailyBonus: number; winCoins: number; lossCoins: number; tutorialCoins: number; betAmounts: number[] };
export const TOURNEY: { sizes: (4 | 8)[]; fees: number[]; freePrize: Record<number, number> };
export const START_ELO: number;
export const RANKS: { min: number; name: string; emoji: string }[];
export function rankOf(elo: number): { min: number; name: string; emoji: string };
export const REACTIONS: string[];
export const STICKERS: { id: string; name: string }[];
export const ROOM_LIMITS: { day: [number, number]; vote: [number, number]; nightScale: [number, number]; passwordLen: number };
export const DEFAULT_ROOM_SETTINGS: RoomSettings;
export function buildRoleListCustom(n: number, cfg?: Partial<RoomSettings['roles']>): Role[];
export function sanitizeRoomSettings(input?: Partial<RoomSettings> & { roles?: Partial<RoomSettings['roles']> }, prev?: RoomSettings): RoomSettings;
export const BOT_NAMES: string[];
export const ACHIEVEMENTS: { code: string; emoji: string; title: string; desc: string }[];
export function buildRoleList(n: number): Role[];
