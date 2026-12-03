// ============================================================
// Секретная консоль (читы). Команды выполняет сервер, клиент только открывает консоль по сочетанию клавиш.
//   /Monakhov, give me some money <N>   — начислить N мяу-коинов (не больше MAX_CHEAT_COINS за раз)
//   /IVAN EMPEROR                       — показать два «императорских» портрета (эффект на экране того, кто ввёл)
// Отключить: MURFIA_CHEATS=0
// ============================================================
import { GameError } from './errors.js';

export const MAX_CHEAT_COINS = 1_000_000;

export function cheatsEnabled() {
  return process.env.MURFIA_CHEATS !== '0';
}

/**
 * @param {{ addCoins(id: string, d: number): number }} store
 * @returns {{ message: string, effect?: 'emperor', coins?: number }}
 */
export function runCheat(store, playerId, rawCmd) {
  if (!cheatsEnabled()) throw new GameError('Консоль отключена на этом сервере');
  const cmd = String(rawCmd ?? '').trim().replace(/\s+/g, ' ');
  if (!cmd) throw new GameError('Введи команду');

  const money = /^\/?monakhov,? give me some money (\d{1,9})$/i.exec(cmd);
  if (money) {
    const n = Number(money[1]);
    if (n < 1) throw new GameError('Сумма должна быть больше нуля');
    if (n > MAX_CHEAT_COINS) throw new GameError(`Слишком жадно: максимум ${MAX_CHEAT_COINS} за раз 😼`);
    const coins = store.addCoins(playerId, n);
    return { message: `💰 Начислено ${n} 🪙. Баланс: ${coins}`, coins };
  }

  if (/^\/?ivan emperor$/i.test(cmd)) {
    return { message: '👑 Да здравствует император!', effect: 'emperor' };
  }

  throw new GameError('Неизвестная команда. Мяу?');
}
