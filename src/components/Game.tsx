// Игровой экран: стол, моя роль, ночные действия/голосование и чат.
import { useEffect, useState } from 'react';
import { AnimatePresence } from 'framer-motion';
import { api } from '../lib/api';
import { useSettings } from '../lib/settings';
import { useGameStore } from '../store/gameStore';
import type { GameView } from '../../shared/types';
import ChatBox from './ChatBox';
import GameTable from './GameTable';
import NightActionPanel from './NightActionPanel';
import RoleCard from './RoleCard';
import RoleModal from './RoleModal';
import VoiceButton from './VoiceButton';
import DuelPanel from './DuelPanel';
import HostPanel from './HostPanel';
import TutorialCoach from './TutorialCoach';
import Timer from './Timer';
import VotePanel from './VotePanel';

export default function Game({ view }: { view: GameView }) {
  const pushToast = useGameStore((s) => s.pushToast);
  const leaveAll = useGameStore((s) => s.leaveAll);
  const setSettingsOpen = useGameStore((s) => s.setSettingsOpen);
  const muted = useSettings((s) => s.muted);
  const confirmLeave = useSettings((s) => s.confirmLeave);
  const setSetting = useSettings((s) => s.set);
  const [picked, setPicked] = useState<string[]>([]);
  const [roleOpen, setRoleOpen] = useState(false); // окно «Моя роль»
  const { me, phase } = view;

  // Выбор сбрасывается при смене шага/фазы
  //useEffect(() => { setPicked([]); }, [phase, view.step, view.night]);

  const isAlive = (id: string) => view.players.find((p) => p.id === id)?.alive ?? false;
  const watching = me.spectator || me.narrator;
  const isSelectable = (id: string) =>
    !watching && (phase === 'vote' && me.alive && id !== me.id && isAlive(id)) ||
    (phase === 'night' && me.canAct && me.targets.includes(id));

  const onCat = (id: string) => {
    if (!isSelectable(id)) return;
    if (phase === 'vote') {
      api.vote(id).catch((e: Error) => pushToast(e.message, 'error'));
      return;
    }
    const need = me.actionKind === 'pick2' ? 2 : 1;
    setPicked((cur) => {
      if (cur.includes(id)) return cur.filter((x) => x !== id);
      return need === 1 ? [id] : [...cur, id].slice(-need);
    });
  };

  const leave = () => {
    if (confirmLeave && !window.confirm(me.spectator ? 'Выйти из комнаты?' : 'Выйти из партии? Твоё место займёт ИИ-кот.')) return;
    api.leaveRoom();
    leaveAll();
  };

  return (
    <div className="mx-auto max-w-6xl p-3 sm:p-5">
      <header className="mb-3 flex items-center justify-between gap-2">
        <div className="text-sm font-black opacity-80">
          🐾 МУР-ФИЯ · комната {view.code}
          {view.tutorial && ' · 🎓 обучение'}
          {view.settings.mode === 'tv' && ' · 📺 Мурфия-ТВ'}
          {me.spectator && !me.narrator && ' · 👀 зритель'}
        </div>
        <div className="flex gap-2">
          {me.role && !watching && phase !== 'reveal' && (
            <button className="btn-primary !px-3 !py-1.5 text-sm" onClick={() => setRoleOpen(true)} title="Карта моей роли">
              🎴 Моя роль
            </button>
          )}
          <VoiceButton />
          <button className="btn-ghost !px-3 !py-1.5" onClick={() => setSetting({ muted: !muted })} aria-label="Звук" title="Звук">{muted ? '🔇' : '🔊'}</button>
          <button className="btn-ghost !px-3 !py-1.5" onClick={() => setSettingsOpen(true)} aria-label="Настройки" title="Настройки">⚙️</button>
          <button className="btn-ghost !px-3 !py-1.5" onClick={leave}>🚪</button>
        </div>
      </header>

      {view.tutorial && <div className="mb-3"><TutorialCoach view={view} /></div>}

      {phase === 'reveal' && !watching ? (
        <div className="card mx-auto max-w-lg !p-6 text-center">
          <h2 className="text-3xl font-black">🎴 Твоя роль</h2>
          <p className="mb-4 font-bold opacity-80">Запомни и никому не говори 🤫</p>
          <RoleCard view={view} variant="full" />
          <p className="mt-3 text-xs font-bold opacity-70">Карту роли можно открыть в любой момент: кнопка «🎴 Моя роль» сверху.</p>
          <div className="mt-4 flex justify-center"><Timer /></div>
        </div>
      ) : (
        <div className="grid gap-4 lg:grid-cols-[1fr_360px]">
          <GameTable view={view} picked={picked} isSelectable={isSelectable} onCat={onCat} />
          <div className="flex min-h-0 flex-col gap-4">
            {me.narrator && <HostPanel view={view} />}
            {!watching && <RoleCard view={view} onOpen={() => setRoleOpen(true)} />}
            {me.spectator && !me.narrator && <div className="card text-sm font-bold">👀 Ты наблюдаешь за партией. Роли скрыты, но можно болтать в чате и ставить мяу-коины на дуэли.</div>}
            {phase === 'night' && !watching && <NightActionPanel view={view} picked={picked} clear={() => setPicked([])} />}
            {phase === 'duel' && <DuelPanel view={view} />}
            {(phase === 'day' || phase === 'vote') && !watching && <VotePanel view={view} />}
            <ChatBox className="h-80" />
          </div>
        </div>
      )}

      <AnimatePresence>
        {roleOpen && <RoleModal view={view} onClose={() => setRoleOpen(false)} />}
      </AnimatePresence>
    </div>
  );
}
