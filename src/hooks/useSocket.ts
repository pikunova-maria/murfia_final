// Подключение к серверу, подписка на события, автоматический вход и реконнект.
import { useEffect } from 'react';
import { socket } from '../lib/socket';
import { loadSession, performLogin } from '../lib/session';
import { sfx } from '../lib/sound';
import { speak } from '../lib/speech';
import { useGameStore } from '../store/gameStore';

export function useSocket() {
  useEffect(() => {
    const st = () => useGameStore.getState();

    const onConnect = async () => {
      st().setConnected(true);
      st().setServerDown(false);
      const saved = loadSession();
      if (saved) {
        try {
          await performLogin(saved);
        } catch (e) {
          st().pushToast((e as Error).message, 'error');
        }
      }
      st().setReady(true);
    };
    // Сервер недоступен: не держим вечную заставку, а показываем экран с подсказкой
    const onConnectError = () => {
      st().setConnected(false);
      st().setServerDown(true);
      st().setReady(true);
    };
    const onDisconnect = () => st().setConnected(false);

    socket.on('connect', () => void onConnect());
    socket.on('connect_error', onConnectError);
    socket.on('disconnect', onDisconnect);
    socket.on('rooms:list', (rooms) => st().setRooms(rooms));
    //socket.on('game:state', (view) => st().setView(view));
    socket.on('tourney:state', (t) => st().setTourney(t));
    socket.on('chat:history', (msgs) => st().setChat(msgs));
    socket.on('chat:message', (m) => {
      st().addChat(m);
      const me = st().profile?.id;
      if (!me || m.from?.id === me) return;
      if (m.mentions?.includes(me)) sfx('mention');
      else if (m.channel === 'system') {
        if (m.narrator) speak(m.text); // реплики ведущего «Мурфия-ТВ»
      } else if (m.meow) sfx('meow', { pitch: 0.9 + Math.random() * 0.4 });
      else sfx('chat');
      if (m.narrator && m.channel === 'system' && m.mentions?.includes(me)) speak(m.text);
    });
    socket.on('chat:reaction', ({ id, reactions }) => st().setReactions(id, reactions));
    socket.on('room:closed', (reason) => { st().leaveAll(); st().pushToast(reason, 'info'); });
    socket.on('profile:update', (profile) => {
      const cur = st().profile;
      const gain = cur && profile.coins > cur.coins ? profile.coins - cur.coins : 0;
      st().setProfile({ ...cur, ...profile, token: cur?.token });
      if (gain > 0) sfx('coin');
    });

    socket.connect();
    return () => {
      socket.off();
      socket.disconnect();
    };
  }, []);
}
