// ============================================================
// «Камень-Ножницы-Бумага»: чистые правила и книга ставок.
// Используется дуэлью при ничьей, разминкой в лобби и турниром.
// ============================================================
import { ECONOMY, RPS_BEATS, RPS_MOVES } from '../shared/constants.js';
import { GameError } from './errors.js';

export const isMove = (m) => RPS_MOVES.includes(m);
export const randomMove = () => RPS_MOVES[Math.floor(Math.random() * RPS_MOVES.length)];

/** Один на один: 'a' | 'b' | 'draw' */
export function duel(a, b) {
  if (a === b) return 'draw';
  return RPS_BEATS[a] === b ? 'a' : 'b';
}

/**
 * Раунд на нескольких игроков. Решает, только если на столе РОВНО два вида ходов:
 * тогда те, чей ход бьёт другой, — победители. Иначе — ничья (все одинаковые или все три вида).
 * @param {Map<string, string>} moves id → ход
 * @returns {{ outcome: 'draw'|'result', winners: string[], losers: string[] }}
 */
export function judgeMany(moves) {
  const kinds = [...new Set(moves.values())];
  if (kinds.length !== 2) return { outcome: 'draw', winners: [], losers: [] };
  const [x, y] = kinds;
  const winMove = RPS_BEATS[x] === y ? x : y;
  const winners = [];
  const losers = [];
  for (const [id, m] of moves) (m === winMove ? winners : losers).push(id);
  return { outcome: 'result', winners, losers };
}

/**
 * Книга ставок. Ставка списывается сразу, выигрыш — вдвое (ставка + столько же).
 * Одна ставка на человека на «матч». Деньги живут в хранилище профилей.
 */
export class BetBook {
  constructor(store) {
    this.store = store;
    /** @type {Map<string, Map<string, { on: string, amount: number }>>} */
    this.books = new Map();
  }

  open(key) { if (!this.books.has(key)) this.books.set(key, new Map()); }
  has(key) { return this.books.has(key); }

  place(key, userId, on, amount) {
    const book = this.books.get(key);
    if (!book) throw new GameError('Ставки на этот матч закрыты');
    if (!ECONOMY.betAmounts.includes(amount)) throw new GameError('Такой ставки нет');
    if (book.has(userId)) throw new GameError('Ты уже сделал ставку на этот матч');
    this.store.addCoins(userId, -amount); // бросит GameError, если монет не хватает
    book.set(userId, { on, amount });
  }

  mine(key, userId) { return this.books.get(key)?.get(userId) ?? null; }

  stats(key) {
    const book = this.books.get(key);
    let total = 0;
    if (book) for (const b of book.values()) total += b.amount;
    return { total, count: book?.size ?? 0 };
  }

  /** Подвести итог: победившим ставкам — выплата ×2. Возвращает { userId → выплата } */
  settle(key, winnerId) {
    const book = this.books.get(key);
    const payouts = new Map();
    if (!book) return payouts;
    for (const [userId, b] of book) {
      if (b.on === winnerId) {
        this.store.addCoins(userId, b.amount * 2);
        payouts.set(userId, b.amount * 2);
      } else {
        payouts.set(userId, 0);
      }
    }
    this.books.delete(key);
    return payouts;
  }

  /** Вернуть ставки (матч не состоялся) */
  refund(key) {
    const book = this.books.get(key);
    const users = [];
    if (book) for (const [userId, b] of book) { this.store.addCoins(userId, b.amount); users.push(userId); }
    this.books.delete(key);
    return users;
  }
}
