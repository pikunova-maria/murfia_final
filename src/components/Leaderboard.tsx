// Публичная таблица лидеров по ELO.
import { useCallback, useEffect, useState } from 'react';
import { RANKS, rankOf } from '../../shared/constants';
import type { LeaderRow } from '../../shared/types';
import { api } from '../lib/api';
import { cn } from '../lib/cn';
import { useGameStore } from '../store/gameStore';
import Avatar from './Avatar';

const MEDAL = ['🥇', '🥈', '🥉'];

function Row({ r, mine }: { r: LeaderRow; mine: boolean }) {
  const rk = rankOf(r.elo);
  const pct = r.games ? Math.round((r.wins / r.games) * 100) : 0;
  return (
    <li className={cn('flex items-center gap-3 rounded-2xl p-2.5', mine ? 'bg-paw/35 ring-2 ring-paw' : 'bg-ink/5 dark:bg-white/10')}>
      <span className="w-9 text-center text-xl font-black">{MEDAL[r.rank - 1] ?? r.rank}</span>
      <Avatar id={r.avatar} size={44} frame={r.frame} />
      <div className="min-w-0 flex-1">
        <div className="truncate font-black">{r.name}{mine && ' (ты)'}</div>
        <div className="text-xs font-bold opacity-75">{rk.emoji} {rk.name}</div>
      </div>
      <div className="text-right">
        <div className="text-lg font-black tabular-nums">{r.elo}</div>
        <div className="text-[11px] font-bold opacity-70">{r.games} игр · {pct}% побед</div>
      </div>
    </li>
  );
}

export default function Leaderboard() {
  const pushToast = useGameStore((s) => s.pushToast);
  const [top, setTop] = useState<LeaderRow[] | null>(null);
  const [me, setMe] = useState<LeaderRow | null>(null);
  const load = useCallback(async () => {
    try { const r = await api.leaderboard(); setTop(r.top); setMe(r.me); } catch (e) { pushToast((e as Error).message, 'error'); }
  }, [pushToast]);
  useEffect(() => { void load(); }, [load]);

  const inTop = !!me && !!top?.some((r) => r.id === me.id);
  return (
    <div className="space-y-4">
      <div className="card">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-2xl font-black">🏆 Таблица лидеров</h2>
          <button className="btn-ghost !px-3 !py-1.5" onClick={() => void load()} aria-label="Обновить">🔄</button>
        </div>
        {!top ? <p className="py-6 text-center font-bold opacity-70">Загружаем…</p>
          : top.length === 0 ? <p className="py-6 text-center font-bold opacity-70">Пока пусто. Сыграй партию — и попади в историю Мурграда 😺</p>
          : <ul className="space-y-2">{top.map((r) => <Row key={r.id} r={r} mine={r.id === me?.id} />)}</ul>}
        {me && !inTop && (
          <>
            <div className="my-2 text-center font-black opacity-60">⋯</div>
            <ul><Row r={me} mine /></ul>
          </>
        )}
      </div>
      <div className="card">
        <h3 className="mb-2 text-lg font-black">🎖 Ранги</h3>
        <ul className="grid gap-1.5 sm:grid-cols-2">
          {RANKS.map((r) => (
            <li key={r.name} className="flex items-center gap-2 rounded-xl bg-ink/5 px-3 py-1.5 text-sm font-extrabold dark:bg-white/10">
              <span className="text-xl">{r.emoji}</span><span className="flex-1">{r.name}</span><span className="opacity-70">от {r.min}</span>
            </li>
          ))}
        </ul>
        <p className="mt-2 text-xs font-bold opacity-70">Рейтинг меняется после партий с живыми игроками: победа над сильными котами даёт больше. Боты рейтинг не получают.</p>
      </div>
    </div>
  );
}
