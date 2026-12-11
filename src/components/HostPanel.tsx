// Панель ведущего «Мурфия-ТВ»: видит все роли и ночные ходы, ведёт партию голосом и репликами.
import { useState } from 'react';
import { ROLE_META } from '../../shared/constants';
import type { GameView } from '../../shared/types';
import { api } from '../lib/api';
import { useGameStore } from '../store/gameStore';

export default function HostPanel({ view }: { view: GameView }) {
  const pushToast = useGameStore((s) => s.pushToast);
  const [text, setText] = useState('');
  const god = view.god;
  const name = (id: string | null) => (id ? view.players.find((p) => p.id === id)?.name ?? '???' : '—');
  const run = (fn: () => Promise<unknown>) => fn().catch((e: Error) => pushToast(e.message, 'error'));

  return (
    <div className="card space-y-3 ring-2 ring-gold">
      <h3 className="text-lg font-black">🎙️ Ты ведущий «Мурфия-ТВ»</h3>
      <p className="text-xs font-bold opacity-75">Ты не играешь, но видишь все роли. Объявляй ночь и день, подогревай интригу — игроки услышат тебя в чате (и синтезом речи, если включено).</p>

      <div className="flex flex-wrap gap-2">
        <button className="btn-primary !py-1.5 text-sm" onClick={() => void run(api.hostNext)}>⏭️ Дальше</button>
        <button className="btn-ghost !py-1.5 text-sm" onClick={() => void run(api.hostPhrase)}>🎲 Фраза кота-ведущего</button>
      </div>
      <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); const t = text.trim(); if (t) void run(() => api.hostAnnounce(t)).then(() => setText('')); }}>
        <input className="input !py-2" value={text} maxLength={200} placeholder="Сказать за ведущего…" onChange={(e) => setText(e.target.value)} />
        <button className="btn-primary" disabled={!text.trim()}>📣</button>
      </form>

      <div>
        <div className="mb-1 text-sm font-black">🎭 Роли за столом</div>
        <ul className="grid grid-cols-2 gap-1 text-xs font-bold">
          {view.players.map((p) => (
            <li key={p.id} className={p.alive ? '' : 'opacity-50 line-through'}>
              {p.role ? ROLE_META[p.role].emoji : '❔'} {p.name}
            </li>
          ))}
        </ul>
      </div>

      {god && (
        <div className="space-y-0.5 rounded-2xl bg-ink/5 p-2 text-xs font-bold dark:bg-white/10">
          <div className="font-black">🌙 Ночные ходы</div>
          <div>🐈‍⬛ Банда: {Object.keys(god.mafiaVotes).length ? Object.entries(god.mafiaVotes).map(([v, t]) => `${name(v)}→${name(t)}`).join(', ') : '—'}</div>
          <div>🧙 Маньяк: {name(god.maniac)}</div>
          <div>🩺 Доктор лечит: {name(god.doctor)}</div>
          <div>🕵️ Детектив проверяет: {name(god.detective)}</div>
          {god.lovers.length > 0 && <div>💘 Пары: {god.lovers.map(([a, b]) => `${name(a)} + ${name(b)}`).join(', ')}</div>}
        </div>
      )}
    </div>
  );
}
