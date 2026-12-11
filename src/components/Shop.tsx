// Магазин косметики за мяу-коины: аватары, рамки, скины карт ролей и карт КНБ.
import { useState, type ReactNode } from 'react';
import { AVATARS, FRAMES, ROLE_SKINS, RPS_MOVES, RPS_SKINS, itemId } from '../../shared/constants';
import type { ItemKind } from '../../shared/constants';
import { api } from '../lib/api';
import { cn } from '../lib/cn';
import { sfx } from '../lib/sound';
import { useGameStore } from '../store/gameStore';
import Avatar from './Avatar';

type Tab = ItemKind;
const TABS: [Tab, string][] = [['avatar', '🐱 Аватары'], ['frame', '🖼 Рамки'], ['roleSkin', '🎴 Скины ролей'], ['rpsSkin', '✊ Скины КНБ']];

interface Entry { ref: string; name: string; price: number; preview: ReactNode }

export default function Shop() {
  const profile = useGameStore((s) => s.profile);
  const setProfile = useGameStore((s) => s.setProfile);
  const toast = useGameStore((s) => s.pushToast);
  const [tab, setTab] = useState<Tab>('avatar');
  const [busy, setBusy] = useState<string | null>(null);
  if (!profile) return null;

  const entries: Record<Tab, Entry[]> = {
    avatar: AVATARS.map((a) => ({ ref: a.id, name: a.breed, price: a.price, preview: <Avatar id={a.id} size={84} frame={profile.equipped.frame} /> })),
    frame: FRAMES.map((f) => ({ ref: f.id, name: f.name, price: f.price, preview: <Avatar id={profile.avatar} size={84} frame={f.id} /> })),
    roleSkin: ROLE_SKINS.map((s) => ({
      ref: s.id, name: s.name, price: s.price,
      preview: (
        <img src="/roles/detective.jpg" alt="" draggable={false}
          style={{ filter: s.filter, borderColor: s.border, background: s.bg }}
          className="h-20 w-28 rounded-xl border-[3px] object-cover" />
      ),
    })),
    rpsSkin: RPS_SKINS.map((s) => ({
      ref: s.id, name: s.name, price: s.price,
      preview: (
        <div className="flex gap-1">
          {RPS_MOVES.map((m) => <img key={m} src={`/rps/${s.id}/${m}.jpg`} alt="" draggable={false} className="h-20 w-14 rounded-lg border border-gold object-cover" />)}
        </div>
      ),
    })),
  };

  const equippedRef = (k: Tab) => (k === 'avatar' ? profile.avatar : profile.equipped[k]);
  const owns = (k: Tab, e: Entry) => e.price === 0 || profile.owned.includes(itemId(k, e.ref));

  const act = async (k: Tab, e: Entry, buy: boolean) => {
    const key = `${k}:${e.ref}`;
    setBusy(key);
    try {
      if (buy) { const r = await api.buy(itemId(k, e.ref)); setProfile({ ...r.profile, token: profile.token }); sfx('coin'); toast(`Куплено: ${e.name} 🎉`, 'good'); }
      else { const r = await api.equip(k, e.ref); setProfile({ ...r.profile, token: profile.token }); toast(`Надето: ${e.name}`, 'good'); }
    } catch (err) { toast((err as Error).message, 'error'); } finally { setBusy(null); }
  };

  return (
    <div className="card">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-2xl font-black">🛍 Магазин</h2>
        <span className="chip !px-3 !py-1.5 text-base">🪙 {profile.coins}</span>
      </div>
      <div className="mb-4 flex flex-wrap gap-1.5" role="tablist">
        {TABS.map(([k, label]) => (
          <button key={k} role="tab" aria-selected={tab === k} data-sfx="tab" onClick={() => setTab(k)}
            className={cn('!px-3 !py-1.5 text-sm', tab === k ? 'btn-primary' : 'btn-ghost')}>{label}</button>
        ))}
      </div>
      <div className="grid grid-cols-2 gap-3 p-1 md:grid-cols-3">
        {entries[tab].map((e) => {
          const own = owns(tab, e);
          const on = equippedRef(tab) === e.ref;
          const key = `${tab}:${e.ref}`;
          return (
            <div key={e.ref} className={cn('zoomable flex flex-col items-center gap-2 rounded-2xl p-3 text-center', on ? 'bg-paw/30 ring-2 ring-paw' : 'bg-ink/5 dark:bg-white/10')}>
              <div className="flex min-h-[5.5rem] items-center justify-center">{e.preview}</div>
              <div className="text-sm font-black leading-tight">{e.name}</div>
              <div className="text-xs font-extrabold opacity-80">{e.price === 0 ? 'Бесплатно' : own ? '✅ Куплено' : `${e.price} 🪙`}</div>
              {on ? <span className="chip !bg-paw/50">Надето</span>
                : own ? <button className="btn-ghost !py-1 text-sm" disabled={busy === key} onClick={() => void act(tab, e, false)}>Надеть</button>
                : <button className="btn-primary !py-1 text-sm" disabled={busy === key || profile.coins < e.price} onClick={() => void act(tab, e, true)}>
                    {profile.coins < e.price ? 'Не хватает 🪙' : 'Купить'}
                  </button>}
            </div>
          );
        })}
      </div>
      <p className="mt-4 text-center text-xs font-bold opacity-70">Покупка за мяу-коины (реальные платежи не подключены). Коины — за вход каждый день, победы, обучение и КНБ.</p>
    </div>
  );
}
