// Комната ожидания: код, игроки, настройки комнаты (хозяин), разминка КНБ, боты, старт.
import { useEffect, useRef, useState } from 'react';
import { MIN_PLAYERS, ROLE_META, ROOM_LIMITS, buildRoleListCustom } from '../../shared/constants';
import type { GameView, Role, RoomSettings, Tri } from '../../shared/types';
import { api, type RoomSettingsPatch } from '../lib/api';
import { cn } from '../lib/cn';
import { useGameStore } from '../store/gameStore';
import Avatar from './Avatar';
import VoiceButton from './VoiceButton';
import ChatBox from './ChatBox';
import PlayerCat from './PlayerCat';
import WarmupPanel from './WarmupPanel';

const TRI: { v: Tri; label: string }[] = [{ v: 'auto', label: 'Авто' }, { v: 'on', label: 'Вкл' }, { v: 'off', label: 'Выкл' }];
const TRI_ROLES = [['doctor', 'Доктор'], ['detective', 'Детектив'], ['cupid', 'Купидон'], ['maniac', 'Маньяк']] as const;

function Seg<T extends string | number>({ value, opts, onChange, disabled }: {
  value: T; opts: { v: T; label: string }[]; onChange: (v: T) => void; disabled: boolean;
}) {
  return (
    <div className="inline-flex overflow-hidden rounded-xl ring-1 ring-ink/15 dark:ring-white/20">
      {opts.map((o) => (
        <button
          key={String(o.v)} type="button" disabled={disabled} onClick={() => onChange(o.v)}
          className={cn('px-2.5 py-1 text-xs font-extrabold transition', value === o.v ? 'bg-paw text-ink' : 'bg-transparent hover:bg-ink/10 dark:hover:bg-white/10', disabled && 'cursor-default')}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

function SettingsPanel({ view, isHost }: { view: GameView; isHost: boolean }) {
  const toast = useGameStore((s) => s.pushToast);
  const st = view.settings;
  const [local, setLocal] = useState({ day: st.day, vote: st.vote, nightScale: st.nightScale });
  const [pass, setPass] = useState('');
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  // подтянуть серверные значения (например, после смены другим клиентом)
  useEffect(() => { setLocal({ day: st.day, vote: st.vote, nightScale: st.nightScale }); }, [st.day, st.vote, st.nightScale]);

  const send = (patch: RoomSettingsPatch) => {
    api.updateSettings(patch).catch((e: Error) => toast(e.message, 'error'));
  };
  const slide = (key: 'day' | 'vote' | 'nightScale', v: number) => {
    setLocal((l) => ({ ...l, [key]: v }));
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => send({ [key]: v } as RoomSettingsPatch), 350);
  };
  const setRole = (key: keyof RoomSettings['roles'], v: Tri | number) => send({ roles: { ...st.roles, [key]: v } });
  const ro = !isHost;

  return (
    <div className="card space-y-3">
      <h3 className="text-lg font-black">⚙️ Настройки комнаты {ro && <span className="chip ml-1">только хозяин меняет</span>}</h3>

      <div className="flex flex-wrap items-center gap-2 text-sm font-extrabold">
        Режим:
        <Seg value={st.mode} disabled={ro} onChange={(v) => send({ mode: v })} opts={[{ v: 'classic', label: '🐈 Классика' }, { v: 'tv', label: '📺 Мурфия-ТВ' }]} />
      </div>
      {st.mode === 'tv' && (
        <p className="rounded-xl bg-paw/20 p-2 text-xs font-bold">
          📺 В «Мурфия-ТВ» хозяин — ведущий: он не играет, видит все роли и ведёт ночь и день голосом. Остальные — игроки или зрители.
        </p>
      )}

      <div className="flex flex-wrap items-center gap-2 text-sm font-extrabold">
        Чёрных котов:
        <Seg value={st.roles.mafia} disabled={ro} onChange={(v) => setRole('mafia', v)}
          opts={[{ v: 0, label: 'Авто' }, ...[1, 2, 3, 4, 5].map((n) => ({ v: n, label: String(n) }))]} />
      </div>
      <div className="grid gap-2 sm:grid-cols-2">
        {TRI_ROLES.map(([k, label]) => (
          <div key={k} className="flex items-center justify-between gap-2 text-sm font-extrabold">
            <span>{ROLE_META[k].emoji} {label}</span>
            <Seg value={st.roles[k]} disabled={ro} onChange={(v) => setRole(k, v)} opts={TRI} />
          </div>
        ))}
      </div>

      <div className="grid gap-2 sm:grid-cols-3">
        <label className="text-xs font-extrabold">☀️ День: {local.day} с
          <input type="range" className="w-full accent-paw-600" disabled={ro} min={ROOM_LIMITS.day[0]} max={ROOM_LIMITS.day[1]} step={10}
            value={local.day} onChange={(e) => slide('day', Number(e.target.value))} />
        </label>
        <label className="text-xs font-extrabold">🗳 Голосование: {local.vote} с
          <input type="range" className="w-full accent-paw-600" disabled={ro} min={ROOM_LIMITS.vote[0]} max={ROOM_LIMITS.vote[1]} step={5}
            value={local.vote} onChange={(e) => slide('vote', Number(e.target.value))} />
        </label>
        <label className="text-xs font-extrabold">🌙 Ночь: ×{local.nightScale}
          <input type="range" className="w-full accent-paw-600" disabled={ro} min={ROOM_LIMITS.nightScale[0]} max={ROOM_LIMITS.nightScale[1]} step={0.25}
            value={local.nightScale} onChange={(e) => slide('nightScale', Number(e.target.value))} />
        </label>
      </div>

      <div className="grid gap-1.5 sm:grid-cols-2">
        <label className="flex items-center gap-2 text-sm font-extrabold">
          <input type="checkbox" className="h-5 w-5 accent-paw-600" disabled={ro} checked={st.rpsTiebreak} onChange={(e) => send({ rpsTiebreak: e.target.checked })} />
          ✊ Дуэль КНБ при ничьей
        </label>
        <label className="flex items-center gap-2 text-sm font-extrabold">
          <input type="checkbox" className="h-5 w-5 accent-paw-600" disabled={ro || !st.rpsTiebreak} checked={st.bets && st.rpsTiebreak} onChange={(e) => send({ bets: e.target.checked })} />
          🪙 Ставки мяу-коинов
        </label>
        <label className="flex items-center gap-2 text-sm font-extrabold">
          <input type="checkbox" className="h-5 w-5 accent-paw-600" disabled={ro} checked={view.isPublic} onChange={(e) => send({ isPublic: e.target.checked })} />
          📣 Показывать в списке комнат
        </label>
      </div>

      <div className="text-sm font-extrabold">
        🔒 Пароль: {view.settings.hasPassword ? <span className="chip">установлен</span> : <span className="chip">нет</span>}
        {isHost && (
          <form className="mt-1 flex gap-2" onSubmit={(e) => { e.preventDefault(); send({ password: pass.trim() || null }); setPass(''); }}>
            <input className="input !py-1.5" type="text" maxLength={ROOM_LIMITS.passwordLen} value={pass} placeholder={view.settings.hasPassword ? 'новый пароль или пусто — снять' : 'задать пароль (закрытая комната)'}
              onChange={(e) => setPass(e.target.value)} />
            <button className="btn-primary !py-1.5">OK</button>
          </form>
        )}
      </div>
    </div>
  );
}

export default function RoomLobby({ view }: { view: GameView }) {
  const pushToast = useGameStore((s) => s.pushToast);
  const leaveAll = useGameStore((s) => s.leaveAll);
  const [busy, setBusy] = useState(false);
  const isHost = view.hostId === view.me.id;
  const tv = view.settings.mode === 'tv';
  const count = Math.max(view.players.length, MIN_PLAYERS);

  const run = async (fn: () => Promise<unknown>) => {
    setBusy(true);
    try { await fn(); } catch (e) { pushToast((e as Error).message, 'error'); } finally { setBusy(false); }
  };
  const copy = async () => {
    try { await navigator.clipboard.writeText(view.code); pushToast('Код скопирован 🐾', 'good'); }
    catch { pushToast(`Код комнаты: ${view.code}`); }
  };
  const leave = () => { api.leaveRoom(); leaveAll(); };

  const composition = buildRoleListCustom(count, view.settings.roles).reduce<Record<string, number>>((m, r) => ({ ...m, [r]: (m[r] || 0) + 1 }), {});

  return (
    <div className="mx-auto max-w-5xl p-4 sm:p-6">
      <header className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-3xl font-black">🐾 Комната ожидания {tv && <span className="chip align-middle">📺 Мурфия-ТВ</span>}</h1>
          <p className="text-sm font-bold opacity-70">
            {view.settings.hasPassword ? '🔒 С паролем' : view.isPublic ? 'Открытая' : 'Закрытая'} · {view.players.length}/{view.maxPlayers} котов
          </p>
        </div>
        <VoiceButton className="ml-auto" />
        <button onClick={copy} className="card !rounded-2xl !p-3 text-center transition hover:scale-105" title="Скопировать код">
          <div className="text-xs font-extrabold opacity-70">КОД КОМНАТЫ</div>
          <div className="text-3xl font-black tracking-[0.3em]">{view.code}</div>
        </button>
      </header>

      {(view.me.spectator || view.me.narrator) && (
        <div className="card mb-4 text-center font-extrabold">
          {view.me.narrator ? '🎙 Ты ведущий «Мурфия-ТВ»: в партии не играешь, но видишь все роли.' : '👀 Ты зритель: смотришь партию и можешь писать в чат.'}
        </div>
      )}

      <div className="grid gap-4 lg:grid-cols-[1fr_380px]">
        <div className="space-y-4">
          <div className="card">
            <div className="grid grid-cols-2 gap-x-3 gap-y-4 pt-3 sm:grid-cols-3 xl:grid-cols-4">
              {view.players.map((p) => (
                <div key={p.id} className="relative">
                  <PlayerCat player={p} isMe={p.id === view.me.id} />
                  {isHost && p.isBot && (
                    <button className="absolute right-1 top-1 z-10 rounded-full bg-red-500 px-2 text-xs font-black text-white"
                      onClick={() => run(() => api.kickBot(p.id))} title="Выгнать бота">✖</button>
                  )}
                </div>
              ))}
              {Array.from({ length: Math.max(0, view.maxPlayers - view.players.length) }).map((_, i) => (
                <div key={`empty-${i}`} className="flex min-h-[8.5rem] items-center justify-center rounded-3xl border-2 border-dashed border-ink/20 text-3xl opacity-40 dark:border-white/20">🐾</div>
              ))}
            </div>
          </div>

          {(view.narrator || view.spectators.length > 0) && (
            <div className="card space-y-2 text-sm font-extrabold">
              {view.narrator && (
                <div className="flex items-center gap-2"><Avatar id={view.narrator.avatar} frame={view.narrator.frame} size={32} /> 🎙 Ведущий: {view.narrator.name}</div>
              )}
              {view.spectators.length > 0 && (
                <div className="flex flex-wrap items-center gap-2">
                  👀 Зрители:
                  {view.spectators.map((s) => (
                    <span key={s.id} className="chip !gap-1.5 !py-1"><Avatar id={s.avatar} frame={s.frame} size={20} />{s.name}</span>
                  ))}
                </div>
              )}
            </div>
          )}

          <SettingsPanel view={view} isHost={isHost} />

          <div className="card">
            <h3 className="font-black">🎭 Роли в партии на {count} котов</h3>
            <div className="mt-2 flex flex-wrap gap-2">
              {Object.entries(composition).map(([role, n]) => (
                <span key={role} className="chip !px-3 !py-1 text-sm" title={ROLE_META[role as Role].desc}>
                  {ROLE_META[role as Role].emoji} {ROLE_META[role as Role].name} × {n}
                </span>
              ))}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {isHost ? (
              <>
                <button className="btn-ghost" disabled={busy || view.players.length >= view.maxPlayers} onClick={() => run(() => api.addBot())}>🤖 + ИИ-кот</button>
                <button className="btn-primary flex-1 text-lg" disabled={busy} onClick={() => run(() => api.start())}>🎬 Начать партию</button>
              </>
            ) : (
              <div className="card flex-1 text-center font-extrabold">⏳ Ждём, пока хозяин начнёт партию…</div>
            )}
            <button className="btn-ghost" onClick={leave}>🚪 Выйти</button>
          </div>
          {isHost && view.players.length < MIN_PLAYERS && (
            <p className="text-sm font-bold opacity-70">Нужно минимум {MIN_PLAYERS} игроков: недостающих заменят ИИ-коты.</p>
          )}
        </div>

        <div className="space-y-4">
          <WarmupPanel view={view} />
          <ChatBox className="h-72" />
        </div>
      </div>
    </div>
  );
}
