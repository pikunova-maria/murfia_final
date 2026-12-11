// Карта роли игрока. full — большая карта при раздаче, compact — кнопка в боковой панели:
// по клику открывается окно с картой и правилами (onOpen).
import { motion } from 'framer-motion';
import { ROLE_META, TEAM_GOAL, TEAM_META } from '../../shared/constants';
import type { GameView } from '../../shared/types';
import { cn } from '../lib/cn';
import { useGameStore } from '../store/gameStore';
import RoleCardFace from './RoleCardFace';

const TEAM_STYLE = {
  town: 'from-paw/60 to-cream-300 dark:from-night-600 dark:to-night-700',
  mafia: 'from-mafia/60 to-night-700 text-cream',
  maniac: 'from-red-400/70 to-night-800 text-cream',
} as const;

interface Props {
  view: GameView;
  variant?: 'full' | 'compact';
  onOpen?: () => void;
}

export default function RoleCard({ view, variant = 'compact', onOpen }: Props) {
  const { me } = view;
  const skin = useGameStore((s) => s.profile?.equipped.roleSkin);
  if (!me.role || !me.team) return null;
  const meta = ROLE_META[me.role];
  const name = (id: string) => view.players.find((p) => p.id === id)?.name ?? '???';

  if (variant === 'full') {
    return (
      <motion.div
        initial={{ rotateY: 180, scale: 0.6, opacity: 0 }}
        animate={{ rotateY: 0, scale: 1, opacity: 1 }}
        transition={{ type: 'spring', stiffness: 110, damping: 15 }}
        style={{ transformStyle: 'preserve-3d' }}
      >
        <RoleCardFace role={me.role} skin={skin} />
        <p className="mt-3 text-sm font-extrabold">🎯 {TEAM_GOAL[me.team]}</p>
        {me.mates.length > 0 && (
          <p className="mt-1 text-sm font-extrabold">🐈‍⬛ Банда: {me.mates.map(name).join(', ')}</p>
        )}
      </motion.div>
    );
  }

  return (
    <motion.button
      type="button"
      onClick={onOpen}
      whileHover={{ y: -3 }}
      whileTap={{ scale: 0.98 }}
      aria-label={`Моя роль: ${meta.name}. Открыть карту и правила`}
      className={cn(
        'flex w-full items-center gap-3 rounded-3xl border-2 border-gold bg-gradient-to-br p-2.5 text-left shadow-card',
        TEAM_STYLE[me.team],
      )}
    >
      <img
        src={`/roles/${me.role}.jpg`}
        alt=""
        draggable={false}
        className="h-16 w-16 shrink-0 rounded-2xl border border-gold object-cover"
      />
      <div className="min-w-0 flex-1">
        <div className="truncate font-display text-lg font-semibold uppercase leading-tight">{meta.name}</div>
        <div className="mt-0.5 flex flex-wrap gap-1">
          <span className="chip">{TEAM_META[me.team].emoji} {TEAM_META[me.team].name}</span>
          {!me.alive && <span className="chip">👻 призрак</span>}
        </div>
        {me.mates.length > 0 && <div className="mt-1 text-xs font-extrabold">🐈‍⬛ Банда: {me.mates.map(name).join(', ')}</div>}
        {me.lover && <div className="mt-1 text-xs font-extrabold">💘 Возлюбленный: {name(me.lover)}</div>}
        {me.investigations.length > 0 && (
          <div className="mt-1 text-xs font-bold">
            🔎 {me.investigations.map((i) => `${name(i.id)} ${i.result === 'mafia' ? '🙀' : '😻'}`).join(' · ')}
          </div>
        )}
        <div className="mt-1 text-xs font-extrabold text-paw-700 dark:text-moon">🎴 Нажми: карта и правила роли</div>
      </div>
    </motion.button>
  );
}
