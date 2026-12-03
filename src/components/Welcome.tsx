// Первый экран: имя и аватар. Профиль сохраняется в localStorage (токен).
import { useState, type FormEvent } from 'react';
import { motion } from 'framer-motion';
import { DEFAULT_AVATAR } from '../../shared/constants';
import { forgetAccount, listAccounts, performLogin, type Session } from '../lib/session';
import Avatar from './Avatar';
import { useGameStore } from '../store/gameStore';
import AvatarPicker from './AvatarPicker';

export default function Welcome() {
  const connected = useGameStore((s) => s.connected);
  const pushToast = useGameStore((s) => s.pushToast);
  const [name, setName] = useState('');
  const [avatar, setAvatar] = useState(DEFAULT_AVATAR);
  const [busy, setBusy] = useState(false);
  const [accounts, setAccounts] = useState<Session[]>(() => listAccounts());
  const [code, setCode] = useState('');
  const [showCode, setShowCode] = useState(false);

  const enter = async (a: Session) => {
    setBusy(true);
    try { await performLogin({ token: a.token, name: a.name, avatar: a.avatar, restore: true }); }
    catch (err) { pushToast((err as Error).message, 'error'); }
    finally { setBusy(false); }
  };
  const enterByCode = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try { await performLogin({ token: code.trim(), name: 'Кот', avatar, restore: true }); }
    catch (err) { pushToast((err as Error).message, 'error'); }
    finally { setBusy(false); }
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      await performLogin({ name: name.trim() || 'Безымянный кот', avatar });
    } catch (err) {
      pushToast((err as Error).message, 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mx-auto flex min-h-full max-w-md flex-col justify-center p-5">
      <motion.div initial={{ opacity: 0, y: 24 }} animate={{ opacity: 1, y: 0 }} className="text-center">
        <div className="relative mx-auto flex h-36 w-64 items-end justify-center">
          {[['maine-coon', -14, -62], ['bengal', 14, 62], ['russian-blue', 0, 0]].map(([id, rot, x]) => (
            <motion.img
              key={String(id)}
              src={`/cats/${id}.jpg`}
              alt=""
              draggable={false}
              initial={{ opacity: 0, y: 30, rotate: 0 }}
              animate={{ opacity: 1, y: 0, rotate: Number(rot), x: Number(x) }}
              transition={{ type: 'spring', stiffness: 90, damping: 12, delay: 0.1 }}
              className="absolute bottom-0 h-36 rounded-xl border-2 border-gold shadow-card"
              style={{ zIndex: Number(rot) === 0 ? 2 : 1 }}
            />
          ))}
        </div>
        <h1 className="hero-title mt-3 text-7xl font-bold sm:text-8xl">МУР-ФИЯ</h1>
        <p className="mt-1 text-lg font-extrabold text-paw-700 dark:text-moon">Кошачьи Разборки в городе Мурград</p>
      </motion.div>

      {accounts.length > 0 && (
        <div className="card mt-6 space-y-2">
          <div className="text-sm font-black">🐈 Мои коты на этом устройстве</div>
          {accounts.map((a) => (
            <div key={a.token} className="flex items-center gap-3 rounded-2xl bg-ink/5 p-2 dark:bg-white/10">
              <Avatar id={a.avatar} size={44} />
              <div className="min-w-0 flex-1 truncate font-black">{a.name}</div>
              <button type="button" className="btn-primary !px-3 !py-1.5 text-sm" disabled={busy || !connected} onClick={() => void enter(a)}>Войти</button>
              <button
                type="button"
                className="btn-ghost !px-2 !py-1.5 text-sm"
                title="Убрать из списка (профиль на сервере останется, вернуться можно по коду)"
                onClick={() => { if (window.confirm(`Убрать «${a.name}» из списка? Вернуться можно будет только по коду восстановления.`)) { forgetAccount(a.token); setAccounts(listAccounts()); } }}
              >✕</button>
            </div>
          ))}
        </div>
      )}

      <form onSubmit={submit} className="card mt-6 space-y-4">
        <label className="block">
          <span className="mb-1 block text-sm font-black">Как тебя зовут, котик?</span>
          <input className="input" value={name} maxLength={16} placeholder="Барсик" onChange={(e) => setName(e.target.value)} autoFocus />
        </label>
        <div>
          <span className="mb-1 block text-sm font-black">Выбери породу</span>
          <AvatarPicker value={avatar} onChange={setAvatar} onlyOwned />
        </div>
        <button className="btn-primary w-full text-lg" disabled={busy || !connected}>
          {connected ? '🐾 Зайти в Мурград' : '⏳ Ищем сервер…'}
        </button>
      </form>

      <div className="mt-4 text-center">
        <button type="button" className="text-sm font-extrabold underline opacity-80" onClick={() => setShowCode((v) => !v)}>
          🔑 Войти по коду восстановления
        </button>
        {showCode && (
          <form onSubmit={enterByCode} className="card mt-2 flex gap-2">
            <input className="input font-mono !py-2 text-xs" value={code} placeholder="Код из профиля старого кота" onChange={(e) => setCode(e.target.value)} />
            <button className="btn-primary" disabled={busy || !connected || code.trim().length < 20}>Войти</button>
          </form>
        )}
      </div>
    </div>
  );
}
