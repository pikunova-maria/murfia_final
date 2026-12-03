// Выбор породы: карточки из колоды. Платные закрыты замком (клик → магазин).
import { AVATARS } from '../../shared/constants';
import { cn } from '../lib/cn';
import { useGameStore } from '../store/gameStore';
import { avatarCardSrc } from './Avatar';

interface Props {
  value: string;
  onChange: (a: string) => void;
  /** Показывать только доступные (бесплатные + купленные). Без флага платные видны с замком. */
  onlyOwned?: boolean;
}

const EMPTY_OWNED: string[] = [];

export default function AvatarPicker({ value, onChange, onlyOwned }: Props) {
  const owned = useGameStore((s) => s.profile?.owned ?? EMPTY_OWNED);
  const setMenuScreen = useGameStore((s) => s.setMenuScreen);
  const hasProfile = useGameStore((s) => !!s.profile);
  const list = AVATARS.filter((a) => !onlyOwned || a.price === 0 || owned.includes(`avatar:${a.id}`));

  return (
    <div className="grid grid-cols-4 gap-2 p-1" role="radiogroup" aria-label="Порода">
      {list.map((a) => {
        const on = value === a.id;
        const locked = a.price > 0 && !owned.includes(`avatar:${a.id}`);
        return (
          <button
            key={a.id}
            type="button"
            role="radio"
            aria-checked={on}
            title={locked ? `${a.breed} — ${a.price} 🪙 в магазине` : a.breed}
            onClick={() => (locked ? hasProfile && setMenuScreen('shop') : onChange(a.id))}
            className={cn(
              'zoomable-lg relative overflow-hidden rounded-xl border-2 transition duration-200',
              on ? 'border-gold shadow-glow ring-2 ring-paw' : 'border-transparent opacity-80 hover:opacity-100',
            )}
          >
            <img src={avatarCardSrc(a.id)} alt={a.breed} draggable={false} loading="lazy"
              className={cn('block aspect-[2/3] w-full object-cover', locked && 'brightness-50')} />
            {locked && (
              <span className="absolute inset-0 flex flex-col items-center justify-center bg-black/30 text-xs font-black text-white">
                <span className="text-2xl">🔒</span>{a.price} 🪙
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}
