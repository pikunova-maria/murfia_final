// Карта КНБ со скином (скин берётся из профиля игрока).
import { RPS_NAMES } from '../../shared/constants';
import type { RpsMove } from '../../shared/types';
import { cn } from '../lib/cn';
import { useGameStore } from '../store/gameStore';

interface Props {
  move: RpsMove | null;
  skin?: string;
  size?: number;
  selected?: boolean;
  disabled?: boolean;
  onClick?: () => void;
  label?: boolean;
  className?: string;
}

export default function RpsCard({ move, skin, size = 88, selected, disabled, onClick, label = true, className }: Props) {
  const mySkin = useGameStore((s) => s.profile?.equipped.rpsSkin);
  const sk = skin ?? mySkin ?? 'classic';
  const inner = move ? (
    <img
      src={`/rps/${sk}/${move}.jpg`}
      alt={RPS_NAMES[move]}
      draggable={false}
      style={{ width: size, height: size * 1.4 }}
      className="rounded-xl object-cover"
    />
  ) : (
    <div style={{ width: size, height: size * 1.4 }} className="flex items-center justify-center rounded-xl bg-navy text-3xl text-gold">🐾</div>
  );
  const base = cn(
    'inline-flex flex-col items-center gap-1 rounded-2xl border-2 bg-navy/90 p-1 text-cream shadow-card transition',
    selected ? 'border-paw ring-4 ring-paw/50' : 'border-gold/70',
    onClick && !disabled && 'zoomable hover:border-paw',
    disabled && 'opacity-60',
    className,
  );
  if (!onClick) return <div className={base}>{inner}{label && move && <span className="text-xs font-extrabold">{RPS_NAMES[move]}</span>}</div>;
  return (
    <button type="button" className={base} onClick={onClick} disabled={disabled} aria-pressed={selected} aria-label={move ? RPS_NAMES[move] : 'карта'}>
      {inner}
      {label && move && <span className="text-xs font-extrabold">{RPS_NAMES[move]}</span>}
    </button>
  );
}
