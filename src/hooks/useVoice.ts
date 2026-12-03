// Голосовой чат: подписка на сигналы и правила «кто кого слышит» по фазе игры.
//  • лобби и итоги — говорят все;
//  • день/голосование/дуэль — говорят живые игроки (призраки и зрители слышны только призракам и зрителям);
//  • ночь — живые молчат, шепчется только банда; призраки слышат всех;
//  • ведущий «Мурфия-ТВ» слышен всем всегда.
import { useEffect } from 'react';
import type { VoiceSignal } from '../../shared/types';
import { socket } from '../lib/socket';
import { useSettings } from '../lib/settings';
import { useVoice, voice } from '../lib/voice';
import { useGameStore } from '../store/gameStore';

export function useVoiceChat() {
  useEffect(() => {
    const peer = (p: { id: string; joined: boolean }) => voice.onPeer(p.id, p.joined);
    const sig = (p: { from: string; data: VoiceSignal }) => void voice.onSignal(p.from, p.data);
    socket.on('voice:peer', peer);
    socket.on('voice:signal', sig);
    const onDisc = () => voice.stop(false);
    socket.on('disconnect', onDisc);
    return () => { socket.off('voice:peer', peer); socket.off('voice:signal', sig); socket.off('disconnect', onDisc); };
  }, []);

  // Вышли из комнаты — выходим из голоса
  const inRoom = useGameStore((s) => !!s.view || !!s.tourney);
  useEffect(() => { if (!inRoom) voice.stop(false); }, [inRoom]);

  const view = useGameStore.getState().view; // читаем без подписки
  const volume = useSettings((s) => s.voiceVolume);
  const active = useVoice((s) => s.active);
  //const peers = useVoice((s) => s.peers);

  useEffect(() => { voice.setVolume(volume); }, [volume]);

  useEffect(() => {
    if (!active) return;
    const muted = new Set<string>();
    if (!view) { voice.setAllowSend(true); voice.setMutedPeers(muted); return; }
    const { me, phase } = view;
    const open = phase === 'lobby' || phase === 'ended';
    const narratorId = view.narrator?.id;
    const byId = new Map(view.players.map((p) => [p.id, p]));
    const mafia = me.role === 'mafia' || me.role === 'godfather';
    const aliveGamer = !!byId.get(me.id)?.alive && !me.spectator;
    const night = phase === 'night' || phase === 'reveal';

    // Могу ли говорить
    let send = true;
    if (!open && !me.narrator && aliveGamer && night) send = mafia && phase === 'night';
    voice.setAllowSend(send);

    // Кого слушаю
   const currentPeers = useVoice.getState().peers;
   for (const id of currentPeers) {
      if (open || id === narratorId) continue;
      const other = byId.get(id);
      const otherAlive = !!other?.alive;          // зрители не в players → «не живой»
      if (!aliveGamer) continue;                  // призраки, зрители и ведущий слышат всех
      if (!otherAlive) { muted.add(id); continue; }
      if (night && !(mafia && me.mates.includes(id))) muted.add(id);
    }
    voice.setMutedPeers(muted);
  }, [active]);
}
