// Экран «Комнаты»: список открытых, вход по коду, создание комнаты.
import { useEffect, useState } from 'react';
import { MAX_PLAYERS, MIN_PLAYERS, ROOM_LIMITS } from '../../shared/constants';
import type { RoomMode, RoomSummary } from '../../shared/types';
import { api } from '../lib/api';
import { cn } from '../lib/cn';
import { useGameStore } from '../store/gameStore';
import Avatar from './Avatar';
import Modal from './Modal';

export default function RoomList() {
  const rooms = useGameStore((s) => s.rooms);
  const setRooms = useGameStore((s) => s.setRooms);
  const pushToast = useGameStore((s) => s.pushToast);
  const [busy, setBusy] = useState(false);
  const [ask, setAsk] = useState<{ code: string; spectate: boolean } | null>(null);
  const [pw, setPw] = useState('');
  const [code, setCode] = useState('');
  const [codePw, setCodePw] = useState('');
  const [needPw, setNeedPw] = useState(false);
  const [max, setMax] = useState(10);
  const [isPublic, setPublic] = useState(true);
  const [password, setPassword] = useState('');
  const [mode, setMode] = useState<RoomMode>('classic');

  const refresh = async () => {
    try { setRooms((await api.listRooms()).rooms); } catch { /* тихо: список обновится позже */ }
  };
  useEffect(() => {
    void refresh();
    const id = setInterval(() => void refresh(), 5000);
    return () => clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const run = async (fn: () => Promise<unknown>) => {
    setBusy(true);
    try { await fn(); return true; } catch (e) { pushToast((e as Error).message, 'error'); return false; } finally { setBusy(false); }
  };
  const join = (r: RoomSummary, spectate: boolean) => {
    if (r.hasPassword) { setPw(''); setAsk({ code: r.code, spectate }); return; }
    void run(() => api.joinRoom(r.code, undefined, spectate));
  };
  const joinByCode = async () => {
    setBusy(true);
    try { await api.joinRoom(code, codePw || undefined); }
    catch (e) {
      const m = (e as Error).message;
      if (/парол/i.test(m)) setNeedPw(true);
      pushToast(m, 'error');
    } finally { setBusy(false); }
  };

  const list = rooms.filter((r) => r.kind === 'game');

  return (
    <div className="space-y-4">
      <div className="grid gap-4 md:grid-cols-2">
        <div className="card space-y-3">
          <h3 className="text-lg font-black">✨ Создать комнату</h3>
          <label className="block text-sm font-extrabold">
            Мест за столом: <span className="text-xl font-black">{max}</span>
            <input type="range" min={MIN_PLAYERS} max={MAX_PLAYERS} value={max} onChange={(e) => setMax(Number(e.target.value))} className="mt-1 w-full accent-paw-600" />
          </label>
          <div className="flex gap-1.5">
            <button type="button" className={cn('flex-1 !py-1.5 text-sm', mode === 'classic' ? 'btn-primary' : 'btn-ghost')} onClick={() => setMode('classic')}>🐈 Классика</button>
            <button type="button" className={cn('flex-1 !py-1.5 text-sm', mode === 'tv' ? 'btn-primary' : 'btn-ghost')} onClick={() => setMode('tv')}>📺 Мурфия-ТВ</button>
          </div>
          {mode === 'tv' && <p className="text-xs font-bold opacity-75">Ты — ведущий: не играешь, видишь все роли и ведёшь ночь и день голосом. Остальные играют, зрители смотрят.</p>}
          <label className="flex items-center gap-2 text-sm font-extrabold">
            <input type="checkbox" checked={isPublic} onChange={(e) => setPublic(e.target.checked)} className="h-5 w-5 accent-paw-600" />
            Показывать в списке открытых комнат
          </label>
          <input className="input" type="text" value={password} maxLength={ROOM_LIMITS.passwordLen} placeholder="🔒 Пароль (необязательно)" onChange={(e) => setPassword(e.target.value)} />
          <button className="btn-primary w-full" disabled={busy}
            onClick={() => void run(() => api.createRoom({ maxPlayers: max, isPublic, password: password || undefined, mode }))}>
            🐈 Создать комнату
          </button>
          <p className="text-xs font-bold opacity-70">Не хватает котов? ИИ-коты займут свободные места: игра начинается от {MIN_PLAYERS} игроков.</p>
        </div>

        <div className="card space-y-3">
          <h3 className="text-lg font-black">🚪 Войти по коду</h3>
          <form className="space-y-2" onSubmit={(e) => { e.preventDefault(); void joinByCode(); }}>
            <input className="input text-center text-xl uppercase tracking-[0.3em]" value={code} maxLength={5} placeholder="КОД" onChange={(e) => setCode(e.target.value.toUpperCase())} />
            {needPw && <input className="input" value={codePw} maxLength={ROOM_LIMITS.passwordLen} placeholder="🔒 Пароль комнаты" onChange={(e) => setCodePw(e.target.value)} />}
            <button className="btn-primary w-full" disabled={busy || code.length < 5}>Войти</button>
          </form>
        </div>
      </div>

      <div className="card">
        <div className="mb-3 flex items-center justify-between">
          <h3 className="text-lg font-black">🏠 Открытые комнаты</h3>
          <button className="btn-ghost !px-3 !py-1.5 text-sm" onClick={() => void refresh()} aria-label="Обновить">🔄</button>
        </div>
        {list.length === 0 ? (
          <p className="py-6 text-center font-bold opacity-70">Пока никого нет. Создай свою комнату — и позови друзей 😺</p>
        ) : (
          <ul className="space-y-2">
            {list.map((r) => (
              <li key={r.code} className="flex items-center gap-3 rounded-2xl bg-ink/5 p-3 dark:bg-white/10">
                <Avatar id={r.hostAvatar} size={46} />
                <div className="min-w-0 flex-1">
                  <div className="truncate font-black">{r.hasPassword && '🔒 '}Комната {r.hostName}</div>
                  <div className="flex flex-wrap gap-1 text-xs font-bold opacity-80">
                    <span>код {r.code} · {r.players}/{r.maxPlayers}</span>
                    {r.mode === 'tv' && <span className="chip">📺 ТВ</span>}
                    {r.running && <span className="chip">идёт игра</span>}
                  </div>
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
        <Modal title="🔒 Закрытая комната" onClose={() => setAsk(null)}>
          <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); void run(() => api.joinRoom(ask.code, pw, ask.spectate)).then((ok) => { if (ok) setAsk(null); }); }}>
            <input className="input" autoFocus value={pw} maxLength={ROOM_LIMITS.passwordLen} placeholder="Пароль" onChange={(e) => setPw(e.target.value)} />
            <button className="btn-primary w-full" disabled={busy || !pw}>Войти</button>
          </form>
        </Modal>
      )}
    </div>
  );
}
