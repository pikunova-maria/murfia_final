// Карта роли в стиле колоды: тёмно-синяя рамка с золотом, рисунок, «особенности роли».
import { ROLE_CARD, ROLE_META, ROLE_SKINS } from '../../shared/constants';
import type { Role } from '../../shared/types';
import { cn } from '../lib/cn';

export default function RoleCardFace({ role, skin = 'classic', className }: { role: Role; skin?: string; className?: string }) {
  const sk = ROLE_SKINS.find((x) => x.id === skin) ?? ROLE_SKINS[0];
  const meta = ROLE_META[role];
  const card = ROLE_CARD[role];

  return (
    <div
      style={{ borderColor: sk.border, backgroundColor: sk.bg }}
      className={cn(
        'relative mx-auto w-full max-w-[21rem] overflow-hidden rounded-[1.6rem] border-[3px] text-cream',
        'shadow-[0_18px_50px_-12px_rgba(0,0,0,0.7)] ring-1 ring-gold-dark',
        className,
      )}
    >
      {/* Шапка с названием и подзаголовком-«таблеткой» */}
      <div className="relative bg-gradient-to-b from-navy-light to-navy px-3 pb-5 pt-3 text-center">
        <h3 className="font-display text-[1.65rem] font-semibold uppercase leading-tight tracking-wide text-gold-light">
          {meta.name}
        </h3>
        <div className="absolute inset-x-0 -bottom-3 z-10 flex justify-center">
          <span className="rounded-full border border-gold bg-navy px-3 py-0.5 text-xs font-bold uppercase tracking-wider text-cream/90">
            ({card.subtitle})
          </span>
        </div>
      </div>

      {/* Рисунок */}
      <div className="relative border-y-2 border-gold/70">
        <img
          src={`/roles/${role}.jpg`}
          alt={meta.name}
          draggable={false}
          style={{ filter: sk.filter }}
          className="block aspect-[726/636] w-full object-cover"
        />
        <div className="pointer-events-none absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-[#120f0d] to-transparent" />
      </div>

      {/* Особенности роли */}
      <div className="bg-[#120f0d] px-4 pb-3 pt-1">
        <div className="font-display text-sm font-semibold uppercase tracking-wider text-gold">Особенности роли:</div>
        <ul className="mt-1 space-y-1 font-display text-[0.95rem] uppercase leading-snug tracking-wide text-cream">
          {card.perks.map((p) => (
            <li key={p}>– {p}</li>
          ))}
        </ul>
      </div>

      {/* Подвал */}
      <div className="flex items-center gap-2 bg-navy px-4 py-2 font-display text-lg uppercase tracking-wide text-gold-light">
        <span className="h-px flex-1 bg-gold/60" />
        Мур-фия — карта роли
        <span className="h-px flex-1 bg-gold/60" />
      </div>
    </div>
  );
}
