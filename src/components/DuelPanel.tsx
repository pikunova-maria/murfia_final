// «Дуэль лапками»: при ничьей в голосовании 2–3 лидера играют в КНБ, проигравший изгнан. Остальные могут ставить мяу-коины.
import { AnimatePresence, motion } from 'framer-motion';
import type { GameView, RpsMove } from '../../shared/types';
import { RPS_MOVES } from '../../shared/constants';
import { api } from '../lib/api';
import { cn } from '../lib/cn';
import { useGameStore } from '../store/gameStore';
import Avatar from './Avatar';
import BetPanel from './BetPanel';
import RpsCard from './RpsCard';
import Timer from './Timer';

export default function DuelPanel({ view }: { view: GameView }) {
  const pushToast = useGameStore((s) => s.pushToast);
  const d = view.duel;
  if (!d) return null;
  const by = (id: string) => view.players.find((p) => p.id === id);
  const meIn = d.pool.includes(view.me.id);
  const iAmDuelist = d.ids.includes(view.me.id);
  const pick = (m: RpsMove) => api.rpsMove(m).catch((e: Error) => pushToast(e.message, 'error'));
  const rev = d.reveal;

  return (
    <div className="card space-y-3">
      <div className="flex items-start justify-between gap-2">
        <div>
          <h3 className="text-lg font-black">✊ Дуэль лапками · раунд {d.round}</h3>
          <p className="text-xs font-bold opacity-75">Проигравший будет изгнан из Мурграда. Ничья — переигровка.</p>
        </div>
        <Timer />
      </div>

      <div className="flex flex-wrap justify-center gap-4">
        {d.ids.map((id) => {
          const p = by(id);
          const inPool = d.pool.includes(id);
          const safe = rev?.safe.includes(id);
          const move = rev?.moves[id] ?? null;
          return (
            <motion.div
              key={id}
              layout
              className={cn('flex flex-col items-center gap-1 rounded-2xl p-2 text-center', inPool ? 'bg-red-500/10 ring-2 ring-red-500/60' : 'bg-ink/5 opacity-70', safe && '!bg-green-500/15 !ring-green-500')}
            >
              {p && <Avatar id={p.avatar} size={56} frame={p.frame} />}
              <div className="max-w-[6rem] truncate text-sm font-black">{p?.name ?? '???'}{id === view.me.id && ' (ты)'}</div>
              {d.stage === 'pick' && inPool && (
                <span className="chip">{d.picked.includes(id) ? '✅ выбрал' : '🤔 думает'}</span>
              )}
              {d.stage !== 'pick' && move && <RpsCard move={move} skin={id === view.me.id ? undefined : 'classic'} size={56} />}
              {!inPool && !d.exiledId && <span className="chip">🛟 спасён</span>}
              {d.exiledId === id && <span className="chip !bg-red-500 !text-white">🐾 изгнан</span>}
            </motion.div>
          );
        })}
      </div>

      <AnimatePresence mode="wait">
        {d.stage === 'pick' && meIn && (
          <motion.div key="pick" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}>
            <p className="mb-2 text-center text-sm font-extrabold">Твой ход, не мешкай! 🐾</p>
            <div className="flex justify-center gap-3">
              {RPS_MOVES.map((m) => (
                <RpsCard key={m} move={m} selected={d.myMove === m} onClick={() => void pick(m)} />
              ))}
            </div>
          </motion.div>
        )}
        {rev && (
          <motion.p key="rev" initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="text-center text-sm font-extrabold">
            {rev.outcome === 'draw' ? '🙀 Ничья! Играем ещё раз' : '⚖️ Раунд сыгран'}
            {rev.auto.length > 0 && ` · не успели и бросили наугад: ${rev.auto.map((id) => by(id)?.name).join(', ')}`}
          </motion.p>
        )}
      </AnimatePresence>

      {!iAmDuelist && view.settings.bets && d.ids.length === 2 && (
        <BetPanel
          options={d.ids.map((id) => ({ id, name: by(id)?.name ?? '???', avatar: by(id)?.avatar ?? '', frame: by(id)?.frame }))}
          bettable={d.bettable}
          myBet={d.myBet}
          total={d.betsTotal}
          onBet={(on, amount) => api.rpsBet({ on, amount })}
        />
      )}
    </div>
  );
}
