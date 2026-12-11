// Экран «КНБ-турнир»: лобби, сетка, мой матч, ставки зрителей, итоги.
import { useState } from 'react';
import { RPS_MOVES } from '../../shared/constants';
import type { RpsMove, TourneyMatch, TourneyPlayer, TourneyView } from '../../shared/types';
import { useCountdown } from '../hooks/useCountdown';
import { api } from '../lib/api';
import { cn } from '../lib/cn';
import { sfx } from '../lib/sound';
import { useGameStore } from '../store/gameStore';
import Avatar from './Avatar';
import BetPanel from './BetPanel';
import ChatBox from './ChatBox';
import RpsCard from './RpsCard';

function PlayerRow({ p, win, picked, score, isMe }: { p: TourneyPlayer | undefined; win: boolean; picked: boolean; score: number; isMe: boolean }) {
  if (!p) return <div className="flex h-9 items-center px-2 text-sm font-bold opacity-50">⏳ ждём соперника</div>;
  return (
    <div className={cn('flex items-center gap-2 rounded-xl px-2 py-1', win && 'bg-gold/30 ring-1 ring-gold', p.eliminated && !win && 'opacity-60')}>
      <Avatar id={p.avatar} frame={p.frame} size={28} dead={p.eliminated && !win} />
      <span className="min-w-0 flex-1 truncate text-sm font-extrabold">{p.name}{p.isBot && ' 🤖'}{isMe && ' (ты)'}</span>
      {picked && <span title="Ход сделан">✅</span>}
      <span className="rounded-lg bg-ink/10 px-2 text-sm font-black tabular-nums dark:bg-white/15">{score}</span>
    </div>
  );
}

export default function TourneyRoomView({ view }: { view: TourneyView }) {
  const profile = useGameStore((s) => s.profile);
  const offset = useGameStore((s) => s.clockOffset);
  const toast = useGameStore((s) => s.pushToast);
  const leaveAll = useGameStore((s) => s.leaveAll);
  const [busy, setBusy] = useState(false);
  const left = useCountdown(view.endsAt, offset);
  const isHost = view.hostId === view.me.id;
  const byId = new Map(view.players.map((p) => [p.id, p]));
  const mySkin = profile?.equipped.rpsSkin ?? 'classic';

  const run = async (fn: () => Promise<unknown>) => {
    setBusy(true);
    try { await fn(); } catch (e) { toast((e as Error).message, 'error'); } finally { setBusy(false); }
  };
  const leave = () => { api.leaveRoom(); leaveAll(); };
  const copy = async () => {
    try { await navigator.clipboard.writeText(view.code); toast('Код скопирован 🐾', 'good'); } catch { toast(`Код комнаты: ${view.code}`); }
  };
  const move = (m: RpsMove) => { sfx('click'); api.rpsMove(m).catch((e: Error) => toast(e.message, 'error')); };

  const rounds = new Map<number, TourneyMatch[]>();
  for (const m of view.matches) rounds.set(m.round, [...(rounds.get(m.round) ?? []), m]);
  const roundNums = [...rounds.keys()].sort((a, b) => a - b);

  const myMatch = view.me.matchId ? view.matches.find((m) => m.id === view.me.matchId) : undefined;
  const bettables = view.matches.filter((m) => m.bettable && m.a && m.b && !m.winner);
  const champ = view.championId ? byId.get(view.championId) : undefined;
  const skinFor = (id: string) => (id === view.me.id ? mySkin : 'classic');

  return (
    <div className="mx-auto max-w-6xl p-4 sm:p-6">
      <header className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-3xl font-black">🏆 КНБ-турнир</h1>
          <div className="mt-1 flex flex-wrap gap-1.5 text-xs">
            <span className="chip">{view.size} игроков</span>
            <span className="chip">{view.fee > 0 ? `взнос ${view.fee} 🪙` : 'без взноса'}</span>
            <span className="chip">🎁 приз {view.prize} 🪙</span>
            {view.hasPassword && <span className="chip">🔒 пароль</span>}
            <span className="chip">{view.isPublic ? 'открытый' : 'закрытый'}</span>
          </div>
        </div>
        <button onClick={copy} className="card !rounded-2xl !p-3 text-center transition hover:scale-105" title="Скопировать код">
          <div className="text-xs font-extrabold opacity-70">КОД</div>
          <div className="text-3xl font-black tracking-[0.3em]">{view.code}</div>
        </button>
      </header>

      <div className="grid gap-4 lg:grid-cols-[1fr_340px]">
        <div className="space-y-4">
          {view.phase === 'lobby' && (
            <div className="card space-y-3">
              <h3 className="font-black">Участники {view.players.length}/{view.size}</h3>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                {view.players.map((p) => (
                  <div key={p.id} className="relative flex flex-col items-center gap-1 rounded-2xl bg-ink/5 p-2 dark:bg-white/10">
                    <Avatar id={p.avatar} frame={p.frame} size={56} />
                    <span className="max-w-full truncate text-sm font-extrabold">{p.name}{p.isBot && ' 🤖'}{p.isHost && ' 👑'}</span>
                    {isHost && p.isBot && (
                      <button className="absolute right-1 top-1 rounded-full bg-red-500 px-1.5 text-xs font-black text-white" title="Выгнать бота" onClick={() => run(() => api.kickBot(p.id))}>✖</button>
                    )}
                  </div>
                ))}
                {Array.from({ length: Math.max(0, view.size - view.players.length) }).map((_, i) => (
                  <div key={i} className="flex min-h-[6rem] items-center justify-center rounded-2xl border-2 border-dashed border-ink/20 text-2xl opacity-40 dark:border-white/20">🐾</div>
                ))}
              </div>
              <div className="flex flex-wrap gap-2">
                {isHost ? (
                  <>
                    <button className="btn-ghost" disabled={busy || view.players.length >= view.size} onClick={() => run(() => api.addBot())}>🤖 + Бот</button>
                    <button className="btn-primary flex-1" disabled={busy} onClick={() => run(() => api.start())}>🎬 Старт (боты добьют места)</button>
                  </>
                ) : <div className="flex-1 text-center font-extrabold">⏳ Ждём, пока хозяин начнёт…</div>}
                <button className="btn-ghost" onClick={leave}>🚪 Выйти</button>
              </div>
            </div>
          )}

          {view.phase !== 'lobby' && (
            <div className="card">
              <div className="mb-3 flex items-center justify-between">
                <h3 className="font-black">{view.roundName || `Раунд ${view.round}`}</h3>
                {view.stage === 'pick' && view.endsAt && <span className="text-lg font-black tabular-nums">⏳ {left}с</span>}
              </div>
              <div className="flex gap-3 overflow-x-auto pb-1">
                {roundNums.map((r) => (
                  <div key={r} className="min-w-[13rem] flex-1 space-y-3">
                    <div className="text-center text-xs font-black uppercase opacity-60">Раунд {r}</div>
                    {rounds.get(r)!.map((m) => (
                      <div key={m.id} className={cn('rounded-2xl bg-ink/5 p-1.5 ring-1 ring-ink/10 dark:bg-white/5 dark:ring-white/15', m.id === view.me.matchId && 'ring-2 ring-paw')}>
                        <PlayerRow p={m.a ? byId.get(m.a) : undefined} win={m.winner === m.a && !!m.a} picked={m.picked[0] && !m.winner} score={m.wins[0]} isMe={m.a === view.me.id} />
                        <PlayerRow p={m.b ? byId.get(m.b) : undefined} win={m.winner === m.b && !!m.b} picked={m.picked[1] && !m.winner} score={m.wins[1]} isMe={m.b === view.me.id} />
                        {m.last && m.a && m.b && (
                          <div className="mt-1 flex items-center justify-center gap-2">
                            <RpsCard move={m.last.a} skin={skinFor(m.a)} size={34} label={false} />
                            <span className="text-xs font-black">{m.last.outcome === 'draw' ? '🤝' : m.last.outcome === 'a' ? '◀' : '▶'}</span>
                            <RpsCard move={m.last.b} skin={skinFor(m.b)} size={34} label={false} />
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                ))}
              </div>
            </div>
          )}

          {view.phase === 'running' && myMatch && !myMatch.winner && !view.me.spectator && !view.me.eliminated && (
            <div className="card text-center">
              <h3 className="mb-2 font-black">
                {view.stage === 'pick' ? '✊ Твой ход! До 2 побед' : view.stage === 'reveal' ? 'Бросок…' : 'Готовимся…'}
              </h3>
              <div className="flex justify-center gap-3">
                {RPS_MOVES.map((m) => (
                  <RpsCard key={m} move={m} size={84} selected={view.me.myMove === m} disabled={view.stage !== 'pick'} onClick={() => move(m)} />
                ))}
              </div>
              {view.me.myMove && <p className="mt-2 text-sm font-bold opacity-70">Ход принят, ждём соперника…</p>}
            </div>
          )}

          {view.phase === 'running' && (view.me.spectator || view.me.eliminated || !myMatch) && bettables.length > 0 && (
            <div className="card space-y-3">
              <h3 className="font-black">🪙 Ставки на матчи</h3>
              {bettables.map((m) => {
                const opts = [m.a, m.b].map((id) => byId.get(id!)).filter((p): p is TourneyPlayer => !!p);
                return (
                  <BetPanel key={m.id} options={opts} bettable={m.bettable} myBet={m.myBet} total={m.betsTotal}
                    onBet={(on, amount) => api.rpsBet({ on, amount, matchId: m.id })} />
                );
              })}
            </div>
          )}

          {view.phase === 'ended' && (
            <div className="card space-y-3 text-center">
              <div className="text-6xl">🏆</div>
              <h2 className="text-3xl font-black">Чемпион: {champ?.name ?? '—'}</h2>
              {champ && <div className="flex justify-center"><Avatar id={champ.avatar} frame={champ.frame} size={96} /></div>}
              {view.payout > 0 && <p className="text-lg font-extrabold">🪙 Твой выигрыш: +{view.payout} мяу-коинов</p>}
              {view.championId === view.me.id && <p className="font-extrabold">Ты чемпион! Лапки выше! 🎉</p>}
              <div className="flex justify-center gap-2">
                {isHost && <button className="btn-primary" disabled={busy} onClick={() => run(() => api.rematch())}>🔁 Реванш</button>}
                <button className="btn-ghost" onClick={leave}>🏠 В меню</button>
              </div>
            </div>
          )}

          {view.phase === 'running' && <button className="btn-ghost" onClick={leave}>🚪 Покинуть турнир</button>}
        </div>

        <ChatBox className="h-[28rem]" />
      </div>
    </div>
  );
}
