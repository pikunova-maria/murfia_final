// Экран «КНБ-турнир»: создание и список открытых турниров.
import { useState } from 'react';
import { ROOM_LIMITS, TOURNEY } from '../../shared/constants';
import type { RoomSummary } from '../../shared/types';
import { api } from '../lib/api';
import { cn } from '../lib/cn';
import { useGameStore } from '../store/gameStore';
import Avatar from './Avatar';
import Modal from './Modal';

export default function TourneyMenu() {
  const rooms = useGameStore((s) => s.rooms);
  const coins = useGameStore((s) => s.profile?.coins ?? 0);
  const pushToast = useGameStore((s) => s.pushToast);
  const [size, setSize] = useState<4 | 8>(4);
  const [fee, setFee] = useState(0);
  const [isPublic, setPublic] = useState(true);
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [ask, setAsk] = useState<{ code: string; spectate: boolean } | null>(null);
  const [pw, setPw] = useState('');

  const prize = fee > 0 ? fee * size : TOURNEY.freePrize[size];
  const list = rooms.filter((r) => r.kind === 'tourney');

  const run = async (fn: () => Promise<unknown>) => {
    setBusy(true);
    try { await fn(); return true; } catch (e) { pushToast((e as Error).message, 'error'); return false; } finally { setBusy(false); }
  };
  const join = (r: RoomSummary, spectate: boolean) => {
    if (r.hasPassword) { setPw(''); setAsk({ code: r.code, spectate }); return; }
    void run(() => api.joinRoom(r.code, undefined, spectate));
  };

  return (
    <div className="space-y-4">
      <div className="card space-y-3">
        <h2 className="text-2xl font-black">✊ КНБ-турнир</h2>
        <p className="text-sm font-bold opacity-80">Сетка на вылет: матчи до двух побед в «Камень-Ножницы-Бумага». Чемпион забирает приз, на матчи можно ставить мяу-коины. Свободные места займут ИИ-коты.</p>
        <div>
          <div className="mb-1 text-sm font-extrabold">Размер сетки</div>
          <div className="flex gap-1.5">
            {TOURNEY.sizes.map((s) => (
              <button key={s} className={cn('flex-1 !py-1.5', size === s ? 'btn-primary' : 'btn-ghost')} onClick={() => setSize(s)}>{s} котов</button>
            ))}
          </div>
        </div>
        <div>
          <div className="mb-1 text-sm font-extrabold">Взнос (у тебя {coins} 🪙)</div>
          <div className="flex gap-1.5">
            {TOURNEY.fees.map((f) => (
              <button key={f} className={cn('flex-1 !py-1.5', fee === f ? 'btn-primary' : 'btn-ghost')} onClick={() => setFee(f)}>{f === 0 ? 'Бесплатно' : `${f} 🪙`}</button>
            ))}
          </div>
        </div>
        <div className="rounded-2xl bg-gold/20 p-2 text-center font-black ring-1 ring-gold/60">🏆 Приз чемпиону: {prize} 🪙{fee > 0 && ' (банк взносов)'}</div>
        <label className="flex items-center gap-2 text-sm font-extrabold">
          <input type="checkbox" checked={isPublic} onChange={(e) => setPublic(e.target.checked)} className="h-5 w-5 accent-paw-600" />
          Показывать в списке открытых турниров
        </label>
        <input className="input" value={password} maxLength={ROOM_LIMITS.passwordLen} placeholder="🔒 Пароль (необязательно)" onChange={(e) => setPassword(e.target.value)} />
        <button className="btn-primary w-full" disabled={busy || coins < fee}
          onClick={() => void run(() => api.createTourney({ size, fee, isPublic, password: password || undefined }))}>
          {coins < fee ? 'Не хватает мяу-коинов' : '✊ Создать турнир'}
        </button>
      </div>

      <div className="card">
        <h3 className="mb-3 text-lg font-black">🏟 Открытые турниры</h3>
        {list.length === 0 ? <p className="py-6 text-center font-bold opacity-70">Турниров пока нет. Создай свой 😺</p> : (
          <ul className="space-y-2">
            {list.map((r) => (
              <li key={r.code} className="flex items-center gap-3 rounded-2xl bg-ink/5 p-3 dark:bg-white/10">
                <Avatar id={r.hostAvatar} size={46} />
                <div className="min-w-0 flex-1">
                  <div className="truncate font-black">{r.hasPassword && '🔒 '}Турнир {r.hostName}</div>
                  <div className="text-xs font-bold opacity-80">код {r.code} · {r.players}/{r.maxPlayers} · взнос {r.fee ? `${r.fee} 🪙` : 'нет'}{r.running && ' · идёт'}</div>
                </div>
                {r.running
                  ? <button className="btn-ghost !py-1.5" disabled={busy} onClick={() => join(r, true)}>👀 Смотреть</button>
                  : <button className="btn-primary !py-1.5" disabled={busy} onClick={() => join(r, false)}>Войти</button>}
              </li>
            ))}
          </ul>
        )}
      </div>

      {ask && (
        <Modal title="🔒 Закрытый турнир" onClose={() => setAsk(null)}>
          <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); void run(() => api.joinRoom(ask.code, pw, ask.spectate)).then((ok) => { if (ok) setAsk(null); }); }}>
            <input className="input" autoFocus value={pw} maxLength={ROOM_LIMITS.passwordLen} placeholder="Пароль" onChange={(e) => setPw(e.target.value)} />
            <button className="btn-primary w-full" disabled={busy || !pw}>Войти</button>
          </form>
        </Modal>
      )}
    </div>
  );
}
