// Главное меню: плитки-кнопки и внутренние экраны (комнаты, турнир, магазин, рейтинг, профиль, правила).
import { useState, type ReactNode } from 'react';
import { motion } from 'framer-motion';
import { MIN_PLAYERS, ROLE_META, ROLES, rankOf } from '../../shared/constants';
import { api } from '../lib/api';
import { logout } from '../lib/session';
import { cn } from '../lib/cn';
import { useGameStore, type MenuScreen } from '../store/gameStore';
import Leaderboard from './Leaderboard';
import ProfileCard from './ProfileCard';
import RoomList from './RoomList';
import Shop from './Shop';
import TourneyMenu from './TourneyMenu';

function Rules() {
  return (
    <div className="card space-y-3 text-sm font-bold">
      <h2 className="text-2xl font-black">📖 Правила Мур-фии</h2>
      <p>Играют от {MIN_PLAYERS} котов. Ночью банда Чёрных Котов выбирает жертву, а особые роли действуют тайно. Днём все обсуждают и голосуют, кого изгнать.</p>
      <p>✊ <b>Дуэль лапками:</b> если при голосовании ничья, лидеры играют в «Камень-Ножницы-Бумага» (10 секунд) — проигравший изгнан. На дуэль можно ставить мяу-коины.</p>
      <ul className="space-y-1.5">
        {ROLES.map((r) => (
          <li key={r} className="rounded-xl bg-ink/5 p-2 dark:bg-white/10"><b>{ROLE_META[r].emoji} {ROLE_META[r].name}</b> — {ROLE_META[r].desc}</li>
        ))}
      </ul>
      <p>🪙 Мяу-коины: +100 за вход каждый день, награда за партии и обучение. Тратятся в магазине и на ставки.</p>
    </div>
  );
}

interface Tile { id: string; emoji: string; title: string; sub: string; badge?: string; onClick: () => void }

export default function Menu() {
  const profile = useGameStore((s) => s.profile);
  const screen = useGameStore((s) => s.menuScreen);
  const setScreen = useGameStore((s) => s.setMenuScreen);
  const setSettingsOpen = useGameStore((s) => s.setSettingsOpen);
  const pushToast = useGameStore((s) => s.pushToast);
  const [busy, setBusy] = useState(false);
  if (!profile) return null;
  const rank = rankOf(profile.elo);

  const run = async (fn: () => Promise<unknown>) => {
    setBusy(true);
    try { await fn(); } catch (e) { pushToast((e as Error).message, 'error'); } finally { setBusy(false); }
  };
  const go = (s: MenuScreen) => () => setScreen(s);

  const tiles: Tile[] = [
    { id: 'quick', emoji: '🎮', title: 'Быстрая игра', sub: 'Сесть за любой стол', onClick: () => void run(() => api.quickGame()) },
    { id: 'rooms', emoji: '🏠', title: 'Комнаты', sub: 'Создать, войти по коду', onClick: go('rooms') },
    { id: 'tutorial', emoji: '🎓', title: 'Обучение за 30 секунд', sub: 'Одна партия с подсказками', badge: profile.tutorialDone ? undefined : '+50 🪙', onClick: () => void run(() => api.startTutorial()) },
    { id: 'tourney', emoji: '✊', title: 'КНБ-турнир', sub: 'Сетка на вылет, ставки', onClick: go('tourney') },
    { id: 'shop', emoji: '🛍', title: 'Магазин', sub: 'Аватары, рамки, скины', onClick: go('shop') },
    { id: 'lb', emoji: '🏆', title: 'Рейтинг', sub: 'Таблица лидеров', onClick: go('leaderboard') },
    { id: 'profile', emoji: '👤', title: 'Профиль', sub: 'Карточка и достижения', onClick: go('profile') },
    { id: 'rules', emoji: '📖', title: 'Правила', sub: 'Роли и механики', onClick: go('rules') },
    { id: 'settings', emoji: '⚙️', title: 'Настройки', sub: 'Звук, тема, вид', onClick: () => setSettingsOpen(true) },
    { id: 'logout', emoji: '🚪', title: 'Сменить кота', sub: 'Выйти (вернуться можно)', onClick: () => { if (window.confirm('Выйти из профиля? Этот кот сохранится в списке «Мои коты» — вернуться можно в один клик.')) logout(); } },
  ];

  let body: ReactNode;
  switch (screen) {
    case 'rooms': body = <RoomList />; break;
    case 'tourney': body = <TourneyMenu />; break;
    case 'shop': body = <Shop />; break;
    case 'leaderboard': body = <Leaderboard />; break;
    case 'profile': body = <ProfileCard />; break;
    case 'rules': body = <Rules />; break;
    default:
      body = (
        <div className="space-y-4">
          <ProfileCard mini />
          <div className="grid grid-cols-2 gap-3 p-1 sm:grid-cols-3 lg:grid-cols-4">
            {tiles.map((t, i) => (
              <motion.button
                key={t.id}
                type="button"
                disabled={busy}
                onClick={t.onClick}
                initial={{ opacity: 0, y: 14 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: i * 0.03 }}
                className={cn('card zoomable relative flex flex-col items-center gap-1 !p-4 text-center', t.id === 'quick' && 'sm:col-span-1 ring-2 ring-paw')}
              >
                {t.badge && <span className="absolute right-2 top-2 rounded-full bg-paw px-2 py-0.5 text-[11px] font-black text-ink">{t.badge}</span>}
                <span className="text-4xl">{t.emoji}</span>
                <span className="font-display text-lg font-semibold uppercase leading-tight">{t.title}</span>
                <span className="text-xs font-bold opacity-70">{t.sub}</span>
              </motion.button>
            ))}
          </div>
        </div>
      );
  }

  return (
    <div className="mx-auto max-w-5xl p-4 sm:p-6">
      <header className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="hero-title text-5xl font-bold sm:text-6xl">МУР-ФИЯ</h1>
          <p className="font-extrabold text-paw-700 dark:text-moon">Кошачьи Разборки в городе Мурград</p>
        </div>
        <div className="flex items-center gap-2">
          <span className="chip !px-3 !py-1.5 text-base" title="Мяу-коины">🪙 {profile.coins}</span>
          <button className="chip !px-3 !py-1.5 text-base" onClick={go('leaderboard')} title="Ранг и рейтинг">{rank.emoji} {profile.elo}</button>
          <button className="btn-ghost !px-3 !py-1.5" onClick={() => setSettingsOpen(true)} aria-label="Настройки">⚙️</button>
        </div>
      </header>
      {screen !== 'home' && <button className="btn-ghost mb-3 !py-1.5 text-sm" onClick={go('home')}>← В меню</button>}
      {body}
    </div>
  );
}
