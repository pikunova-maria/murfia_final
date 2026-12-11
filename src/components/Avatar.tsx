// Аватар кота: «мордочка» породы/героя в рамке профиля (рамки продаются в магазине).
import { AVATARS, FRAMES } from '../../shared/constants';
import { cn } from '../lib/cn';

interface Props {
  id: string;
  size?: number;
  dead?: boolean;
  /** id рамки из магазина; по умолчанию золотая */
  frame?: string;
  className?: string;
}

export default function Avatar({ id, size = 48, dead, frame = 'gold', className }: Props) {
  const breed = AVATARS.find((a) => a.id === id);
  const fr = FRAMES.find((f) => f.id === frame) ?? FRAMES[0];
  const pad = Math.max(2, Math.round(size / 16));
  const inner = size - pad * 2;
  return (
    <span
      className={cn('inline-flex shrink-0 items-center justify-center rounded-full', dead && 'grayscale', className)}
      style={{
        width: size,
        height: size,
        padding: pad,
        background: fr.bg,
        boxShadow: fr.glow ? `0 0 ${Math.round(size / 3)}px ${fr.glow}, 0 2px 6px rgba(0,0,0,.3)` : '0 2px 6px rgba(0,0,0,.3)',
      }}
    >
      {breed ? (
        <img
          src={`/cats/${breed.id}-face.jpg`}
          alt={breed.breed}
          title={breed.breed}
          draggable={false}
          style={{ width: inner, height: inner }}
          className="rounded-full object-cover"
        />
      ) : (
        <span
          style={{ width: inner, height: inner, fontSize: inner * 0.7, lineHeight: 1 }}
          className="flex items-center justify-center rounded-full bg-cream"
        >
          {id}
        </span>
      )}
    </span>
  );
}

/** Адрес большой карточки аватара: у бесплатных пород — карточка, у героев магазина — мордочка */
export function avatarCardSrc(id: string): string {
  const a = AVATARS.find((x) => x.id === id);
  return a && a.price === 0 ? `/cats/${id}.jpg` : `/cats/${id}-face.jpg`;
}
