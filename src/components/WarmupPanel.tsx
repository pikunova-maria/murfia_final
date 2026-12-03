// «🐾 Пока ждём — сыграем?» — разминка КНБ в лобби со счётчиком побед.
import { useState } from 'react';
import { RPS_MOVES, RPS_NAMES } from '../../shared/constants';
import type { GameView, RpsMove } from '../../shared/types';
import { useCountdown } from '../hooks/useCountdown';
import { api } from '../lib/api';
import { sfx } from '../lib/sound';
import { useGameStore } from '../store/gameStore';
import RpsCard from './RpsCard';

export default function WarmupPanel({ view }: { view: GameView }) {
  const w = view.warmup;
  const offset = useGameStore((s) => s.clockOffset);
  const toast = useGameStore((s) => s.pushToast);
  const [busy, setBusy] = useState(false);
  const left = useCountdown(w?.round?.endsAt ?? null, offset);
  if (!w) return null;

  const nameOf = (id: string) => view.players.find((p) => p.id === id)?.name ?? view.spectators.find((p) => p.id === id)?.name ?? 'кот';
  const toggle = async () => {
    setBusy(true);
    try { await api.warmup(!w.joined); } catch (e) { toast((e as Error).message, 'error'); } finally { setBusy(false); }
  };
  const play = (m: RpsMove) => {
    sfx('click');
    api.rpsMove(m).catch((e: Error) => toast(e.message, 'error'));
  };
  const r = w.round;
  const rows = Object.entries(w.scores).sort((a, b) => b[1] - a[1]).slice(0, 5);
  const verdict = r?.reveal
    ? r.reveal.outcome === 'win' ? '🏆 Ты победил!' : r.reveal.outcome === 'lose' ? '😿 Проиграл' : '🤝 Ничья'
    : null;

  return (
    <div className="card space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-lg font-black">🐾 Пока ждём — сыграем?</h3>
        <button className={w.joined ? 'btn-ghost !py-1.5' : 'btn-primary !py-1.5'} disabled={busy} onClick={() => void toggle()}>
          {w.joined ? 'Выйти из разминки' : '✊ Играть'}
        </button>
      </div>

      {w.joined && r && (
        <div className="rounded-2xl bg-ink/5 p-3 text-center dark:bg-white/10">
          <div className="mb-2 text-sm font-extrabold">
            Раунд {r.no}: {r.opponent ? `против ${r.opponent.name}${r.opponent.virtual ? ' (виртуальный кот)' : ''}` : 'ищем соперника…'}
            {r.stage === 'pick' && <span className="ml-2 tabular-nums">⏳ {left}с</span>}
          </div>
          {r.stage === 'pick' || !r.reveal ? (
            <div className="flex justify-center gap-2">
              {RPS_MOVES.map((m) => (
                <RpsCard key={m} move={m} size={64} selected={r.myMove === m} disabled={!r.opponent} onClick={() => play(m)} />
              ))}
            </div>
          ) : (
            <div>
              <div className="flex items-center justify-center gap-4">
                <RpsCard move={r.reveal.my} size={64} />
                <span className="font-black">vs</span>
                <RpsCard move={r.reveal.opp} size={64} />
              </div>
              <div className="mt-2 text-lg font-black">{verdict}</div>
              <div className="text-xs font-bold opacity-70">{RPS_NAMES[r.reveal.my]} — {RPS_NAMES[r.reveal.opp]}</div>
            </div>
          )}
        </div>
      )}
      {w.joined && !r && <p className="text-sm font-bold opacity-70">Ждём следующий раунд…</p>}

      <div className="text-sm font-extrabold">
        🏅 Твои победы: {w.scores[view.me.id] ?? 0}
        {rows.length > 0 && (
          <div className="mt-1 flex flex-wrap gap-1.5">
            {rows.map(([id, n]) => <span key={id} className="chip">{nameOf(id)}: {n}</span>)}
          </div>
        )}
      </div>
    </div>
  );
}
