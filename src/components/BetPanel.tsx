// Ставки мяу-коинов на дуэль/матч: выбрать кота, выбрать сумму. Выплата ×2 победителям ставок (считает сервер).
import { useState } from 'react';
import { ECONOMY } from '../../shared/constants';
import { sfx } from '../lib/sound';
import { cn } from '../lib/cn';
import { useGameStore } from '../store/gameStore';
import Avatar from './Avatar';

interface Opt { id: string; name: string; avatar: string; frame?: string }
interface Props {
  options: Opt[];
  bettable: boolean;
  myBet: { on: string; amount: number } | null;
  total: number;
  onBet: (on: string, amount: number) => Promise<unknown>;
}

export default function BetPanel({ options, bettable, myBet, total, onBet }: Props) {
  const coins = useGameStore((s) => s.profile?.coins ?? 0);
  const toast = useGameStore((s) => s.pushToast);
  const [on, setOn] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  if (myBet) {
    const who = options.find((o) => o.id === myBet.on);
    return (
      <div className="rounded-2xl bg-gold/20 p-3 text-center text-sm font-extrabold ring-1 ring-gold/60">
        🪙 Твоя ставка: {myBet.amount} на {who?.name ?? 'кота'}. Банк: {total} 🪙
      </div>
    );
  }
  if (!bettable) return total > 0 ? <div className="text-center text-xs font-bold opacity-80">Банк ставок: {total} 🪙</div> : null;

  const place = async (amount: number) => {
    if (!on) { toast('Сначала выбери, на кого ставишь 🐾', 'info'); return; }
    setBusy(true);
    try { await onBet(on, amount); sfx('coin'); } catch (e) { toast((e as Error).message, 'error'); } finally { setBusy(false); }
  };

  return (
    <div className="rounded-2xl bg-gold/15 p-3 ring-1 ring-gold/50">
      <div className="mb-2 text-center text-sm font-black">🪙 Поставь мяу-коины (у тебя {coins}). Угадал — ×2!</div>
      <div className="mb-2 flex justify-center gap-3">
        {options.map((o) => (
          <button
            key={o.id}
            type="button"
            onClick={() => setOn(o.id)}
            aria-pressed={on === o.id}
            className={cn('flex flex-col items-center gap-1 rounded-2xl p-2 text-xs font-extrabold transition zoomable', on === o.id ? 'bg-paw/40 ring-2 ring-paw' : 'bg-ink/5 dark:bg-white/10')}
          >
            <Avatar id={o.avatar} size={44} frame={o.frame} />
            <span className="max-w-[5.5rem] truncate">{o.name}</span>
          </button>
        ))}
      </div>
      <div className="flex justify-center gap-2">
        {ECONOMY.betAmounts.map((a) => (
          <button key={a} type="button" className="btn-primary !px-3 !py-1.5 text-sm" disabled={busy || coins < a} onClick={() => void place(a)}>
            {a} 🪙
          </button>
        ))}
      </div>
    </div>
  );
}
