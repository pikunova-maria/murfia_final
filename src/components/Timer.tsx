import { useEffect, useRef } from 'react';
import { useCountdown } from '../hooks/useCountdown';
import { sfx } from '../lib/sound';
import { cn } from '../lib/cn';
import { useGameStore } from '../store/gameStore';

/** Обратный отсчёт фазы + полоска прогресса. В последние 10 секунд дня/голосования/дуэли — тихий «тик». */
export default function Timer({ className }: { className?: string }) {
  const endsAt = useGameStore((s) => s.view?.phaseEndsAt ?? null);
  const phase = useGameStore((s) => s.view?.phase);
  const offset = useGameStore((s) => s.clockOffset);
  const total = useGameStore((s) => s.phaseTotal);
  const left = useCountdown(endsAt, offset);
  const lastTick = useRef(-1);

  useEffect(() => {
    if (!endsAt || left <= 0 || left > 10 || left === lastTick.current) return;
    if (phase !== 'day' && phase !== 'vote' && phase !== 'duel') return;
    lastTick.current = left;
    sfx('tick', { pitch: left <= 3 ? 1.35 : 1 });
  }, [left, endsAt, phase]);

  if (!endsAt) return null;
  const pct = total > 0 ? Math.min(100, Math.max(0, (left * 1000 * 100) / total)) : 0;
  const urgent = left <= 10 && left > 0;
  return (
    <div className={cn('min-w-[7rem]', className)} aria-label={`Осталось ${left} секунд`}>
      <div className={cn('text-right text-lg font-black tabular-nums', urgent && 'text-red-500')}>⏳ {left}с</div>
      <div className="h-2 overflow-hidden rounded-full bg-black/15">
        <div className={cn('h-full rounded-full transition-[width] duration-300', urgent ? 'bg-red-500' : 'bg-paw')} style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}
