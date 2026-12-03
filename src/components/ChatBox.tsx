// Чат: дневной (все), ночной (только банда), призрачный (мёртвые), системные сообщения и реплики ведущего.
// Реакции-лапки на реплики (наведи на сообщение), @ник — упоминание (клик по имени вставляет @ник).
import { useEffect, useMemo, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import { REACTIONS, STICKERS } from '../../shared/constants';
import type { ChatChannel, ChatMessage } from '../../shared/types';
import { api } from '../lib/api';
import { cn } from '../lib/cn';
import { sfx } from '../lib/sound';
import { useGameStore } from '../store/gameStore';
import Avatar from './Avatar';

const CHANNEL_LABEL: Record<ChatChannel, string> = {
  day: '', mafia: '🐈‍⬛ банда', ghost: '👻 призраки', system: '',
};
type Tab = 'all' | 'talk' | 'events';

/** Подсветить @ники в тексте */
function renderText(text: string, myName: string) {
  const parts = text.split(/(@[^\s@,.!?:;]+)/g);
  return parts.map((p, i) =>
    p.startsWith('@')
      ? <b key={i} className={cn('rounded px-1', p.slice(1).toLowerCase() === myName.toLowerCase() ? 'bg-paw text-ink' : 'bg-gold/30')}>{p}</b>
      : <span key={i}>{p}</span>,
  );
}

export default function ChatBox({ className }: { className?: string }) {
  const chat = useGameStore((s) => s.chat);
  const view = useGameStore((s) => s.view);
  const profile = useGameStore((s) => s.profile);
  const pushToast = useGameStore((s) => s.pushToast);
  const [text, setText] = useState('');
  const [tab, setTab] = useState<Tab>('all');
  const [stickersOpen, setStickersOpen] = useState(false);
  const endRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => { endRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' }); }, [chat.length, tab]);

  const shown = useMemo(
    () => chat.filter((m) => tab === 'all' || (tab === 'events' ? m.channel === 'system' : m.channel !== 'system')),
    [chat, tab],
  );

  // Турнир: у него нет view игры, чат общий
  const me = view?.me;
  const phase = view?.phase;
  const mafia = me?.role === 'mafia' || me?.role === 'godfather';

  let canType = true;
  let placeholder = 'Мяукни что-нибудь… (@ник — позвать кота)';
  if (me && phase) {
    if (me.narrator) placeholder = 'Ведущий пишет через панель 🎙️';
    if (phase === 'night') {
      canType = !me.alive || mafia || me.spectator;
      placeholder = !me.alive ? 'Шепчем с призраками…' : mafia ? 'Шепни банде…' : me.spectator ? 'Зрители болтают…' : 'Ночью коты спят 😴';
    } else if (phase === 'execution' || phase === 'reveal') {
      canType = !me.alive || me.spectator;
      placeholder = me.alive && !me.spectator ? 'Тсс, сейчас не время' : 'Шепчем с призраками…';
    } else if (!me.alive && phase !== 'lobby' && phase !== 'ended') {
      placeholder = 'Призрак шепчет другим призракам…';
    }
  }

  const send = async (t: string) => {
    const v = t.trim();
    if (!v) return;
    try {
      await api.chat(v);
      setText('');
    } catch (e) {
      pushToast((e as Error).message, 'error');
    }
  };

  const sendSticker = async (id: string) => {
    setStickersOpen(false);
    try { await api.sticker(id); } catch (e) { pushToast((e as Error).message, 'error'); }
  };

  const react = (m: ChatMessage, emoji: string) => {
    sfx('reaction');
    api.react(m.id, emoji).catch((e: Error) => pushToast(e.message, 'error'));
  };

  const mention = (name?: string) => {
    if (!name) return;
    setText((t) => `${t}${t && !t.endsWith(' ') ? ' ' : ''}@${name} `);
    inputRef.current?.focus();
  };

  const myId = profile?.id;
  const myName = profile?.name ?? '';

  return (
    <div className={cn('card flex min-h-0 flex-col', className)}>
      <div className="mb-2 flex items-center justify-between gap-2">
        <div className="text-sm font-black opacity-70">💬 Чат Мурграда</div>
        <div className="flex gap-1" role="tablist">
          {([['all', 'Все'], ['talk', 'Реплики'], ['events', 'События']] as [Tab, string][]).map(([k, l]) => (
            <button
              key={k}
              type="button"
              role="tab"
              aria-selected={tab === k}
              data-sfx="tab"
              onClick={() => setTab(k)}
              className={cn('rounded-full px-2.5 py-0.5 text-xs font-extrabold transition', tab === k ? 'bg-paw text-ink' : 'bg-ink/10 dark:bg-white/15')}
            >
              {l}
            </button>
          ))}
        </div>
      </div>
      <div className="min-h-0 flex-1 space-y-1.5 overflow-y-auto pr-1" aria-live="polite">
        {shown.map((m) => {
          const mentioned = !!myId && !!m.mentions?.includes(myId);
          const reactions = Object.entries(m.reactions ?? {}).filter(([, ids]) => ids.length > 0);
          const canReact = m.channel !== 'system' || !!m.narrator;
          return (
            <motion.div
              key={m.id}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              className={cn(
                'group relative rounded-2xl px-3 py-1.5 text-sm',
                m.channel === 'system' && !m.narrator && 'bg-paw/25 text-center font-bold dark:bg-moon/10',
                m.narrator && 'bg-gold/25 text-center font-extrabold ring-1 ring-gold/60',
                m.channel === 'mafia' && 'bg-mafia/25 ring-1 ring-mafia/50',
                m.channel === 'ghost' && 'bg-ink/10 italic opacity-80 dark:bg-white/10',
                m.channel === 'day' && 'bg-white/70 dark:bg-night-900/60',
                mentioned && 'mention-flash ring-2 ring-paw',
              )}
            >
              {m.channel === 'system' ? (
                <span>{m.text}</span>
              ) : (
                <>
                  <button type="button" data-nosfx className="font-black hover:underline" onClick={() => mention(m.from?.name)} title="Позвать: @ник">
                    {m.from && <Avatar id={m.from.avatar} size={22} className="mr-1.5 inline-flex align-text-bottom" />}{m.from?.name}
                  </button>
                  {CHANNEL_LABEL[m.channel] && <span className="chip ml-1.5">{CHANNEL_LABEL[m.channel]}</span>}
                  {m.sticker ? (
                    <img
                      src={`/stickers/${m.sticker}.png`}
                      alt={m.text}
                      title={m.text}
                      draggable={false}
                      className="mx-auto mt-1 block max-h-28 w-auto max-w-[8rem] drop-shadow"
                    />
                  ) : (
                  <span className="font-semibold">: {m.meow ? <b>{m.text} 🐾</b> : renderText(m.text, myName)}</span>
                  )}
                </>
              )}

              {reactions.length > 0 && (
                <div className="mt-1 flex flex-wrap justify-center gap-1">
                  {reactions.map(([emoji, ids]) => (
                    <button
                      key={emoji}
                      type="button"
                      onClick={() => react(m, emoji)}
                      className={cn('rounded-full px-1.5 py-0.5 text-xs font-extrabold ring-1 transition hover:scale-110',
                        myId && ids.includes(myId) ? 'bg-paw/50 ring-paw' : 'bg-white/60 ring-ink/10 dark:bg-white/10')}
                    >
                      {emoji} {ids.length}
                    </button>
                  ))}
                </div>
              )}

              {canReact && (
                <div className="pointer-events-none absolute -top-3 right-2 z-10 hidden gap-0.5 rounded-full bg-white px-1.5 py-0.5 shadow-lg ring-1 ring-ink/10 group-hover:pointer-events-auto group-hover:flex dark:bg-night-800">
                  {REACTIONS.map((e) => (
                    <button key={e} type="button" data-nosfx onClick={() => react(m, e)} className="text-base transition hover:scale-125" aria-label={`Реакция ${e}`}>
                      {e}
                    </button>
                  ))}
                </div>
              )}
            </motion.div>
          );
        })}
        <div ref={endRef} />
      </div>
      {stickersOpen && canType && (
        <div className="mt-2 grid grid-cols-4 gap-1.5 rounded-2xl bg-ink/5 p-2 dark:bg-white/10" role="menu" aria-label="Стикеры">
          {STICKERS.map((st) => (
            <button key={st.id} type="button" role="menuitem" onClick={() => void sendSticker(st.id)} title={st.name} className="zoomable rounded-xl p-1 transition hover:bg-paw/30">
              <img src={`/stickers/${st.id}.png`} alt={st.name} draggable={false} className="mx-auto h-14 w-auto object-contain" />
            </button>
          ))}
        </div>
      )}
      <form className="mt-2 flex gap-2" onSubmit={(e) => { e.preventDefault(); void send(text); }}>
        <input
          ref={inputRef}
          className="input !py-2"
          value={text}
          maxLength={200}
          disabled={!canType}
          placeholder={placeholder}
          onChange={(e) => setText(e.target.value)}
        />
        <button type="button" className="btn-ghost !px-3" disabled={!canType} onClick={() => setStickersOpen((o) => !o)} aria-expanded={stickersOpen} title="Стикеры">🖼️</button>
        <button type="button" className="btn-ghost !px-3" disabled={!canType} onClick={() => void send('Мяу!')} title="Просто мяукнуть">
          🐾
        </button>
        <button type="submit" className="btn-primary" disabled={!canType || !text.trim()}>
          ➤
        </button>
      </form>
    </div>
  );
}
