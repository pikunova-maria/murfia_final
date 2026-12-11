// Профиль: большая карточка аватара (приближается при наведении), рамка, ранг/ELO, статистика, достижения.
import { useState } from 'react';
import { ACHIEVEMENTS, DEFAULT_AVATAR, RANKS, rankOf } from '../../shared/constants';
import { api } from '../lib/api';
import { cn } from '../lib/cn';
import { loadSession, saveProfileLocal } from '../lib/session';
import { useGameStore } from '../store/gameStore';
import Avatar, { avatarCardSrc } from './Avatar';
import AvatarPicker from './AvatarPicker';

function RecoveryCode() {
  const pushToast = useGameStore((s) => s.pushToast);
  const [shown, setShown] = useState(false);
  const token = loadSession()?.token;
  if (!token) return null;
  return (
    <div className="mt-4 rounded-2xl bg-ink/5 p-3 text-sm dark:bg-white/10">
      <div className="font-black">🔑 Код восстановления</div>
      <p className="text-xs font-bold opacity-70">Сохрани его: по коду можно вернуть этого кота на другом устройстве или после очистки браузера. Никому не показывай — это ключ к твоему профилю.</p>
      <div className="mt-2 flex gap-2">
        <input readOnly className="input font-mono !py-1.5 text-xs" value={shown ? token : '•'.repeat(24)} onFocus={(e) => e.currentTarget.select()} />
        <button type="button" className="btn-ghost !px-3 !py-1.5" onClick={() => setShown((v) => !v)}>{shown ? '🙈' : '👁️'}</button>
        <button
          type="button"
          className="btn-primary !px-3 !py-1.5"
          onClick={() => { void navigator.clipboard?.writeText(token).then(() => pushToast('Код скопирован 🐾', 'good'), () => pushToast('Не удалось скопировать — выдели код вручную', 'error')); }}
        >📋</button>
      </div>
    </div>
  );
}

export default function ProfileCard({ mini }: { mini?: boolean }) {
  const profile = useGameStore((s) => s.profile);
  const setProfile = useGameStore((s) => s.setProfile);
  const pushToast = useGameStore((s) => s.pushToast);
  const setMenuScreen = useGameStore((s) => s.setMenuScreen);
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState('');
  const [avatar, setAvatar] = useState(DEFAULT_AVATAR);
  if (!profile) return null;

  const startEdit = () => { setName(profile.name); setAvatar(profile.avatar); setEditing(true); };
  const save = async () => {
    try {
      const r = await api.updateProfile({ name, avatar });
      setProfile({ ...r.profile, token: profile.token });
      saveProfileLocal(r.profile.name, r.profile.avatar);
      setEditing(false);
    } catch (e) { pushToast((e as Error).message, 'error'); }
  };
  const rate = profile.games ? Math.round((profile.wins / profile.games) * 100) : 0;
  const rank = rankOf(profile.elo);
  const next = RANKS.find((r) => r.min > profile.elo);
  const pct = next ? Math.min(100, Math.round(((profile.elo - rank.min) / (next.min - rank.min)) * 100)) : 100;

  if (mini) {
    return (
      <div className="card flex items-center gap-3">
        <Avatar id={profile.avatar} size={64} frame={profile.equipped.frame} />
        <div className="min-w-0 flex-1">
          <div className="truncate text-xl font-black">{profile.name}</div>
          <div className="text-sm font-extrabold">{rank.emoji} {rank.name} · {profile.elo}</div>
        </div>
        <button className="btn-ghost !px-3" onClick={() => setMenuScreen('profile')}>👤</button>
      </div>
    );
  }

  return (
    <div className="card">
      <div className="flex flex-wrap items-start gap-5">
        <div className="mx-auto sm:mx-0">
          <div className="zoomable-lg relative w-40 overflow-hidden rounded-2xl border-[3px] border-gold shadow-card">
            <img src={avatarCardSrc(profile.avatar)} alt="Моя карточка" draggable={false} className="block aspect-[2/3] w-full object-cover" />
          </div>
        </div>
        <div className="min-w-0 flex-1 space-y-3">
          <div className="flex items-center gap-3">
            <Avatar id={profile.avatar} size={56} frame={profile.equipped.frame} />
            <div className="min-w-0 flex-1">
              <div className="truncate text-3xl font-black">{profile.name}</div>
              <div className="font-extrabold">{rank.emoji} {rank.name} · ELO {profile.elo}</div>
            </div>
            <button className="btn-ghost !px-3" onClick={editing ? () => setEditing(false) : startEdit} aria-label="Редактировать профиль">{editing ? '✖' : '✏️'}</button>
          </div>
          <div>
            <div className="h-2.5 overflow-hidden rounded-full bg-ink/10 dark:bg-white/15">
              <div className="h-full rounded-full bg-paw" style={{ width: `${pct}%` }} />
            </div>
            <div className="mt-0.5 text-xs font-bold opacity-70">{next ? `До «${next.name}»: ${next.min - profile.elo} ELO` : 'Высший ранг! 🦁'}</div>
          </div>
          <div className="flex flex-wrap gap-1.5">
            <span className="chip">🪙 {profile.coins}</span>
            <span className="chip">🎮 Игр: {profile.games}</span>
            <span className="chip">🏆 Побед: {profile.wins}</span>
            <span className="chip">📈 {rate}%</span>
            <span className="chip">✊ КНБ: {profile.rpsWins}/{profile.rpsGames}</span>
          </div>
          <button className="btn-ghost !py-1.5 text-sm" onClick={() => setMenuScreen('shop')}>🛍 Рамки и скины — в магазине</button>
        </div>
      </div>

      {editing && (
        <div className="mt-4 space-y-3">
          <input className="input" value={name} maxLength={16} onChange={(e) => setName(e.target.value)} />
          <AvatarPicker value={avatar} onChange={setAvatar} onlyOwned />
          <button className="btn-primary w-full" onClick={save}>💾 Сохранить</button>
        </div>
      )}

      <div className="mt-5">
        <div className="mb-2 text-sm font-black opacity-70">Достижения</div>
        <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
          {ACHIEVEMENTS.map((a) => {
            const got = profile.achievements.includes(a.code);
            return (
              <div key={a.code} title={`${a.title}: ${a.desc}`}
                className={cn('zoomable flex flex-col items-center rounded-2xl p-2 text-center text-[11px] font-extrabold leading-tight',
                  got ? 'bg-paw/40' : 'bg-ink/5 opacity-50 grayscale dark:bg-white/10')}>
                <span className="text-2xl">{a.emoji}</span>{a.title}
              </div>
            );
          })}
        </div>
      </div>
      <RecoveryCode />
    </div>
  );
}
