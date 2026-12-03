// Игровые события → оверлеи, тосты и звуки.
// Звуки (категория «игровые»): раздача, ночь, день, ночной ход, начало голосования, голос принят,
// изгнание, смерть, победа города, тик таймера (см. Timer.tsx). В тихом режиме звучит только «критичное».
import { useEffect } from 'react';
import { socket } from '../lib/socket';
import { sfx } from '../lib/sound';
import { useGameStore } from '../store/gameStore';
import { ACHIEVEMENTS } from '../../shared/constants';
import type { GameEvent } from '../../shared/types';

export function useGameEvents() {
  useEffect(() => {
    const nameOf = (id: string) => useGameStore.getState().view?.players.find((p) => p.id === id)?.name ?? 'кот';
    const myId = () => useGameStore.getState().profile?.id;

    const onEvent = (e: GameEvent) => {
      const st = useGameStore.getState();
      switch (e.kind) {
        case 'phase':
          if (e.phase === 'reveal') sfx('cardFlip');
          if (e.phase === 'night') { st.showOverlay(e, 2400); sfx('night'); }
          if (e.phase === 'day') { st.showOverlay(e, 2400); sfx('day'); }
          if (e.phase === 'vote') { st.showOverlay(e, 2400); sfx('voteStart', { critical: true }); }
          if (e.phase === 'duel') sfx('duelHit');
          break;
        case 'morning':
          st.showOverlay(e, 5500);
          for (const d of e.deaths) sfx('death', { critical: d.id === myId() });
          if (!e.deaths.length) sfx('day');
          break;
        case 'execution':
          st.showOverlay(e, 4200);
          sfx('exile', { critical: e.player?.id === myId() });
          if (e.player?.id === myId()) sfx('death', { critical: true });
          break;
        case 'detective':
          sfx('nightAction');
          st.pushToast(
            e.result === 'mafia'
              ? `🙀 ${nameOf(e.targetId)} — из банды Чёрных Котов!`
              : `😻 ${nameOf(e.targetId)} — мирный`,
            e.result === 'mafia' ? 'error' : 'good',
          );
          break;
        case 'love':
          st.pushToast(`💘 Тебя связали любовью с ${nameOf(e.withId)}`, 'good');
          break;
        case 'duel':
          sfx('duelHit');
          break;
        case 'duelEnd':
          if (e.exiledId === myId()) sfx('death', { critical: true });
          else if (e.payout > 0) { sfx('duelWin'); st.pushToast(`🪙 Ставка сыграла! +${e.payout} мяу-коинов`, 'good'); }
          else sfx('exile');
          break;
        case 'mention':
          sfx('mention');
          st.pushToast(`🐾 ${e.from} упомянул тебя`, 'info');
          break;
        case 'gameover': {
          const team = st.view?.me.team;
          if (!team || e.winner === 'draw') sfx(e.winner === 'mafia' ? 'winMafia' : 'winTown');
          else if (e.winner === team) sfx(team === 'town' ? 'winTown' : 'winMafia');
          else sfx('lose');
          break;
        }
      }
    };

    const onProfile = (_p: unknown, unlocked: string[]) => {
      for (const code of unlocked) {
        const a = ACHIEVEMENTS.find((x) => x.code === code);
        if (a) { useGameStore.getState().pushToast(`${a.emoji} Достижение: «${a.title}»`, 'good'); sfx('bonus'); }
      }
    };

    socket.on('game:event', onEvent);
    socket.on('profile:update', onProfile);

    // Изменения собственного состояния: голос принят, ночной ход сделан; раздача карты
    //const unsub = useGameStore.subscribe((s, prev) => {
      //const v = s.view;
      //const pv = prev.view;
      //if (!v || !pv) return;
      //if (v.phase === 'vote' && pv.phase === 'vote' && v.me.myVote !== undefined && v.me.myVote !== pv.me.myVote) sfx('voteAccepted');
      //if (v.phase === 'night' && v.me.acted && !pv.me.acted) sfx('nightAction');
   //});

    return () => {
      socket.off('game:event', onEvent);
      socket.off('profile:update', onProfile);
      //unsub();
    };
  }, []);
}
