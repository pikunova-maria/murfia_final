// Ночной фон СЦЕНЫ стола: луна, мерцающие звёзды и коты, бредущие по крышам (рисуется внутри .scene-night).
import { motion } from 'framer-motion';
import { useMemo } from 'react';

export default function NightSky() {
  const stars = useMemo(
    () => Array.from({ length: 24 }, (_, i) => ({
      id: i, left: Math.random() * 100, top: Math.random() * 60,
      size: 2 + Math.random() * 3, delay: Math.random() * 3,
    })),
    [],
  );
  const cats = [
    { emoji: '🐈‍⬛', y: 6, dur: 22, delay: 0 },
    { emoji: '🐈', y: 2, dur: 30, delay: 6 },
    { emoji: '😼', y: 10, dur: 26, delay: 12 },
  ];
  return (
    <div className="pointer-events-none absolute inset-0 z-0 overflow-hidden">
      {stars.map((s) => (
        <span
          key={s.id}
          className="absolute animate-twinkle rounded-full bg-moon"
          style={{ left: `${s.left}%`, top: `${s.top}%`, width: s.size, height: s.size, animationDelay: `${s.delay}s` }}
        />
      ))}
      <div className="absolute right-[6%] top-[5%] h-16 w-16 rounded-full bg-moon shadow-glow">
        <div className="absolute left-3 top-4 h-3 w-3 rounded-full bg-amber-200/70" />
        <div className="absolute bottom-3 right-4 h-4 w-4 rounded-full bg-amber-200/60" />
      </div>
      {cats.map((c, i) => (
        <motion.div
          key={i}
          className="absolute text-3xl"
          style={{ bottom: `${c.y}%` }}
          initial={{ x: '-12vw' }}
          animate={{ x: '112vw' }}
          transition={{ duration: c.dur, delay: c.delay, repeat: Infinity, ease: 'linear' }}
        >
          <motion.span animate={{ y: [0, -6, 0] }} transition={{ duration: 0.6, repeat: Infinity }} className="inline-block">
            {c.emoji}
          </motion.span>
        </motion.div>
      ))}
    </div>
  );
}
