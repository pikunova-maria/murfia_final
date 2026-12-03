// Обучение «за 30 секунд»: подсказки по шагам короткой партии с ИИ-котами.
import { AnimatePresence, motion } from 'framer-motion';
import type { GameView } from '../../shared/types';
import { useSettings } from '../lib/settings';

const HINTS: Record<string, { emoji: string; title: string; text: string }> = {
  reveal: { emoji: '🎴', title: 'Твоя карта', text: 'Тебе выпала роль Кот-Доктор. Запомни её — карту всегда можно открыть кнопкой «🎴 Моя роль».' },
  night_act: { emoji: '🩺', title: 'Сейчас ночь — ты доктор', text: 'Выбери, кого лечить: нажми на кота за столом, затем подтверди. Можно вылечить и себя!' },
  night_wait: { emoji: '🌙', title: 'Ночь', text: 'Ночью коты по очереди «просыпаются». Подожди — скоро наступит утро.' },
  morning: { emoji: '🌅', title: 'Утро', text: 'Утром объявляют, кто пострадал. Если лечил верно — жертва спасена!' },
  day: { emoji: '☀️', title: 'День', text: 'Обсуждай в чате, подозревай, зови друг друга через @ник. Готов — жми «Готов к голосованию».' },
  vote: { emoji: '🐾', title: 'Голосование', text: 'Нажми на кота, которого хочешь изгнать. Голос можно менять до конца таймера.' },
  duel: { emoji: '✊', title: 'Ничья — дуэль!', text: 'При ничьей лидеры играют в «камень-ножницы-бумага». Проигравший изгнан.' },
  exile: { emoji: '⚖️', title: 'Изгнание', text: 'Самый подозрительный кот покидает Мурград. Роль раскрывается!' },
  done: { emoji: '🎓', title: 'Ты прошёл обучение!', text: 'Теперь ты готов к настоящим партиям. Мяу!' },
};

export default function TutorialCoach({ view }: { view: GameView }) {
  const hints = useSettings((s) => s.hints);
  const t = view.tutorial;
  if (!t || !hints) return null;
  const h = HINTS[t.step] ?? HINTS.reveal;
  const saved = t.step === 'morning' && t.saved != null ? (t.saved ? ' Ты спас кота — отлично!' : ' Нападение удалось — в следующий раз угадай точнее.') : '';
  return (
    <AnimatePresence mode="wait">
      <motion.div
        key={t.step}
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0 }}
        className="card !bg-gradient-to-br !from-gold-light/90 !to-paw/80 !text-ink ring-2 ring-gold-dark"
      >
        <div className="flex items-start gap-3">
          <div className="text-4xl">{h.emoji}</div>
          <div>
            <div className="text-xs font-black uppercase tracking-wider opacity-70">🎓 Обучение</div>
            <div className="text-lg font-black">{h.title}</div>
            <p className="text-sm font-bold">{h.text}{saved}</p>
            {t.step === 'done' && !!t.reward && <p className="mt-1 text-sm font-black">🪙 Награда: +{t.reward} мяу-коинов</p>}
          </div>
        </div>
      </motion.div>
    </AnimatePresence>
  );
}
