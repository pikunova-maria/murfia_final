// Окно «Моя роль»: карта + цель, банда, возлюбленный, результаты проверок. Закрывается кликом по фону или Esc.
import { useEffect } from 'react';
import { motion } from 'framer-motion';
import { ROLE_META, TEAM_GOAL, TEAM_META } from '../../shared/constants';
import type { GameView } from '../../shared/types';
import { sfx } from '../lib/sound';
import { useGameStore } from '../store/gameStore';
import RoleCardFace from './RoleCardFace';

export default function RoleModal({ view, onClose }: { view: GameView; onClose: () => void }) {
  const { me } = view;
  const skin = useGameStore((s) => s.profile?.equipped.roleSkin);

  useEffect(() => {
    sfx('cardFlip');
    return () => sfx('modalClose');
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  if (!me.role || !me.team) return null;
  const name = (id: string) => view.players.find((p) => p.id === id)?.name ?? '???';

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={`Карта роли: ${ROLE_META[me.role].name}`}
      className="fixed inset-0 z-[60] flex overflow-y-auto bg-black/75 p-4 backdrop-blur-sm"
    >
      <motion.div
        initial={{ rotateY: 90, scale: 0.8, opacity: 0 }}
        animate={{ rotateY: 0, scale: 1, opacity: 1 }}
        exit={{ rotateY: -90, scale: 0.8, opacity: 0 }}
        transition={{ type: 'spring', stiffness: 160, damping: 18 }}
        onClick={(e) => e.stopPropagation()}
        className="m-auto w-full max-w-sm"
      >
        <RoleCardFace role={me.role} skin={skin} />

        <div className="mt-3 space-y-1.5 rounded-2xl bg-navy/95 p-3 text-sm font-bold text-cream ring-1 ring-gold/60">
          <div className="flex flex-wrap items-center gap-2">
            <span className="chip !bg-gold/25">{TEAM_META[me.team].emoji} {TEAM_META[me.team].name}</span>
            {!me.alive && <span className="chip !bg-white/15">👻 призрак</span>}
          </div>
          <p>🎯 {TEAM_GOAL[me.team]}</p>
          {me.mates.length > 0 && <p>🐈‍⬛ Банда: {me.mates.map(name).join(', ')}</p>}
          {me.lover && <p>💘 Возлюбленный: {name(me.lover)}</p>}
          {me.investigations.length > 0 && (
            <p>
              🔎 Проверки:{' '}
              {me.investigations.map((i) => `${name(i.id)} ${i.result === 'mafia' ? '🙀' : '😻'}`).join(' · ')}
            </p>
          )}
        </div>

        <button type="button" className="btn-primary mt-3 w-full text-lg" onClick={onClose}>
          Понятно 🐾
        </button>
      </motion.div>
    </motion.div>
  );
}
