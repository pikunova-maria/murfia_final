// Корень приложения. «Роутинг» вычисляется из состояния:
// нет профиля → Welcome; нет комнаты → Menu; лобби → RoomLobby; партия → Game; итоги → Results;
// КНБ-турнир → TourneyRoomView.
// Тема интерфейса (светлая/тёмная) задаётся ТОЛЬКО настройками (см. lib/settings.ts) и не зависит от игровой ночи:
// за день/ночь отвечает «сцена» стола (см. Game.tsx и класс .scene-*).
import { AnimatePresence } from 'framer-motion';
import type { ReactNode } from 'react';
import CheatConsole from './components/CheatConsole';
import CatBackdrop from './components/CatBackdrop';
import DailyBonusModal from './components/DailyBonusModal';
import EventOverlay from './components/EventOverlay';
import Game from './components/Game';
import Menu from './components/Menu';
import Results from './components/Results';
import RoomLobby from './components/RoomLobby';
import SettingsModal from './components/SettingsModal';
import Toasts from './components/Toasts';
import TourneyRoomView from './components/TourneyRoomView';
import Welcome from './components/Welcome';
import { useGameEvents } from './hooks/useGameEvents';
import { useSocket } from './hooks/useSocket';
import { useUiSounds } from './hooks/useUiSounds';
import { useVoiceChat } from './hooks/useVoice';
import { useGameStore } from './store/gameStore';

export default function App() {
  return <div>TEST APP</div>;
  useSocket();
  useGameEvents();
  useUiSounds();
  useVoiceChat();

  const profile = useGameStore((s) => s.profile);
  const view = useGameStore((s) => s.view);
  const tourney = useGameStore((s) => s.tourney);
  const ready = useGameStore((s) => s.ready);
  const connected = useGameStore((s) => s.connected);
  const serverDown = useGameStore((s) => s.serverDown);
  const settingsOpen = useGameStore((s) => s.settingsOpen);
  const dailyBonus = useGameStore((s) => s.dailyBonus);

  let screen: ReactNode;
  if (!ready) screen = <div className="flex min-h-screen items-center justify-center text-6xl animate-float">🐾</div>;
  else if (!profile) screen = <Welcome />;
  else if (tourney) screen = <TourneyRoomView view={tourney} />;
  else if (!view) screen = <Menu />;
  else if (view.phase === 'lobby') screen = <RoomLobby view={view} />;
  else if (view.phase === 'ended') screen = <Results view={view} />;
  else screen = <Game view={view} />;

  return (
    <div className="min-h-screen">
      <CatBackdrop />
      {!connected && ready && (
        <div className="sticky top-0 z-50 bg-red-500 px-3 py-1.5 text-center text-sm font-extrabold text-white">
          {serverDown
            ? '📡 Не удаётся подключиться к серверу. Он запущен? В папке проекта выполни npm run dev и проверь http://localhost:3001/health'
            : '📡 Связь потеряна — переподключаемся… Ты вернёшься в свою комнату автоматически.'}
        </div>
      )}
      {screen}
      <AnimatePresence>{settingsOpen && <SettingsModal key="settings" />}</AnimatePresence>
      <AnimatePresence>{dailyBonus > 0 && profile && <DailyBonusModal key="bonus" />}</AnimatePresence>
      <CheatConsole />
      <EventOverlay />
      <Toasts />
    </div>
  );
}
