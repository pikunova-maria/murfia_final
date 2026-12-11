// ============================================================
// Экономика и рейтинг: ELO по результатам партии, награды в мяу-коинах.
// Чистые функции — их легко тестировать без сети и базы.
// ============================================================
import { START_ELO, ECONOMY } from '../shared/constants.js';

/** Минимальный рейтинг: ниже не опускаемся */
export const MIN_ELO = 100;

/**
 * Изменение рейтинга для каждого человека-участника.
 * Команды сравниваются по среднему рейтингу (боты считаются как START_ELO):
 * победа над более сильной командой даёт больше, поражение от более слабой — отнимает больше.
 * @param {{ id: string, team: string, elo?: number|null, human: boolean }[]} participants
 * @param {string|null} winner 'town' | 'mafia' | 'maniac' | 'draw'
 * @returns {Map<string, number>} id → дельта
 */
export function computeElo(participants, winner, K = 32) {
  const out = new Map();
  const avg = (arr) => arr.reduce((s, p) => s + (p.elo ?? START_ELO), 0) / Math.max(1, arr.length);
  for (const p of participants) {
    if (!p.human) continue;
    if (!winner || winner === 'draw') { out.set(p.id, 0); continue; }
    const mine = participants.filter((x) => x.team === p.team);
    const opp = participants.filter((x) => x.team !== p.team);
    if (!opp.length) { out.set(p.id, 0); continue; }
    const expected = 1 / (1 + 10 ** ((avg(opp) - avg(mine)) / 400));
    const won = p.team === winner;
    let delta = Math.round(K * ((won ? 1 : 0) - expected));
    delta = won ? Math.max(4, delta) : Math.min(-4, delta); // рейтинг всегда двигается
    out.set(p.id, delta);
  }
  return out;
}

/** Награда за партию в мяу-коинах */
export const coinsFor = (won) => (won ? ECONOMY.winCoins : ECONOMY.lossCoins);

/** Сегодняшняя дата для ежедневного бонуса (по времени сервера) */
export function today(now = new Date()) {
  const p = (n) => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${p(now.getMonth() + 1)}-${p(now.getDate())}`;
}
