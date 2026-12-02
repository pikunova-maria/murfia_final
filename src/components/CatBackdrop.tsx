// Фон всего приложения: ночной/дневной Мурград с крышами, окошками, силуэтами котов и светящимися глазами.
// Цвета берутся из CSS-переменных темы интерфейса (см. index.css), игровая фаза на него не влияет.
import { memo, useMemo } from 'react';

const SKY_FAR =
  'M0 620 L0 540 L60 540 L60 500 L120 500 L120 560 L190 560 L190 470 L250 470 L250 530 L330 530 L330 580 L400 580 L400 490 L470 490 L470 545 L540 545 L540 600 L620 600 L620 510 L690 510 L690 560 L760 560 L760 480 L830 480 L830 540 L920 540 L920 590 L990 590 L990 500 L1060 500 L1060 560 L1140 560 L1140 470 L1210 470 L1210 535 L1290 535 L1290 585 L1360 585 L1360 505 L1430 505 L1430 555 L1510 555 L1510 520 L1600 520 L1600 620 Z';
const ROOFS =
  'M0 900 L0 735 L90 735 L140 690 L190 735 L300 735 L300 705 L330 705 L330 680 L350 680 L350 705 L380 705 L380 735 L520 735 L585 675 L650 735 L800 735 L800 760 L930 760 L930 720 L1010 720 L1050 665 L1090 720 L1220 720 L1220 750 L1340 750 L1340 700 L1380 700 L1380 670 L1405 670 L1405 700 L1440 700 L1440 735 L1530 735 L1560 705 L1600 735 L1600 900 Z';

const WINDOWS: [number, number, number][] = [
  [215, 575, 0], [275, 545, 1], [435, 560, 2], [575, 628, 0], [715, 585, 1], [790, 560, 2], [955, 615, 0],
  [1085, 575, 1], [1170, 560, 2], [1235, 560, 0], [1385, 605, 1], [1460, 580, 2],
  [120, 785, 1], [450, 790, 0], [700, 800, 2], [1000, 800, 1], [1160, 800, 0], [1490, 790, 2],
];

function CatBackdropImpl() {
  const stars = useMemo(
    () => Array.from({ length: 70 }, (_, i) => ({ i, x: (i * 137.5) % 1600, y: (i * 61.3) % 430, r: 1 + ((i * 7) % 5) / 3, d: (i % 7) * 0.45 })),
    [],
  );
  return (
    <div className="cat-backdrop" aria-hidden="true">
      <svg viewBox="0 0 1600 900" preserveAspectRatio="xMidYMax slice" className="h-full w-full">
        <defs>
          <radialGradient id="bd-moon-glow">
            <stop offset="0" stopColor="var(--bd-moon)" stopOpacity=".55" />
            <stop offset="1" stopColor="var(--bd-moon)" stopOpacity="0" />
          </radialGradient>
          {/* Сидящий кот (силуэт) */}
          <g id="bd-cat-sit">
            <path d="M28 100 C18 72 26 46 46 40 L44 18 L58 32 L74 32 L88 18 L88 40 C108 46 116 72 106 100 Z" />
            <path d="M104 98 C140 96 150 52 124 46" fill="none" stroke="currentColor" strokeWidth="9" strokeLinecap="round" />
          </g>
          {/* Выгнутый кот */}
          <g id="bd-cat-arch">
            <path d="M10 100 L14 78 C16 52 44 40 70 48 C96 40 124 52 126 78 L130 100 L116 100 L112 84 L98 84 L96 100 L50 100 L48 84 L34 84 L28 100 Z" />
            <path d="M12 74 L2 52 L24 62 Z M26 60 L22 40 L40 52 Z" />
            <path d="M128 70 C150 56 150 30 134 18" fill="none" stroke="currentColor" strokeWidth="8" strokeLinecap="round" />
          </g>
          {/* Кот, смотрящий с крыши (голова и уши) */}
          <g id="bd-cat-peek">
            <path d="M0 60 C0 30 22 20 40 22 L48 2 L62 20 L82 20 L96 2 L100 24 C118 30 124 44 124 60 Z" />
          </g>
        </defs>

        {/* Светило и звёзды */}
        <circle cx="1280" cy="170" r="230" fill="url(#bd-moon-glow)" />
        <circle cx="1280" cy="170" r="74" fill="var(--bd-moon)" />
        <circle cx="1255" cy="150" r="14" fill="var(--bd-crater)" opacity=".5" />
        <circle cx="1305" cy="200" r="20" fill="var(--bd-crater)" opacity=".4" />
        <g style={{ opacity: 'var(--bd-star)' }}>
          {stars.map((s) => (
            <circle key={s.i} cx={s.x} cy={s.y} r={s.r} fill="#FDF2B8" className="bd-twinkle" style={{ animationDelay: `${s.d}s` }} />
          ))}
        </g>
        {/* Кот на фоне луны */}
        <g transform="translate(1235 105) scale(.6)" style={{ color: 'var(--bd-moon-cat)' }} fill="currentColor">
          <use href="#bd-cat-sit" />
        </g>

        {/* Дальний город и ближние крыши */}
        <path d={SKY_FAR} fill="var(--bd-far)" />
        <path d={ROOFS} fill="var(--bd-near)" />

        {/* Окошки */}
        {WINDOWS.map(([x, y, k], i) => (
          <rect key={i} x={x} y={y} width="16" height="22" rx="2" fill="var(--bd-window)" className={`bd-win bd-win-${k}`} />
        ))}

        {/* Коты на крышах */}
        <g style={{ color: 'var(--bd-cat)' }} fill="currentColor">
          <g transform="translate(20 645) scale(.9)"><use href="#bd-cat-sit" /></g>
          <g transform="translate(1445 660) scale(.75)"><use href="#bd-cat-sit" /></g>
          <g transform="translate(395 650) scale(.85)"><use href="#bd-cat-arch" /></g>
          <g transform="translate(945 678) scale(.7)"><use href="#bd-cat-peek" /></g>
        </g>

        {/* Светящиеся глаза в тёмном переулке */}
        {[[250, 835], [840, 850], [1330, 838]].map(([x, y], i) => (
          <g key={i} className="bd-eyes" style={{ animationDelay: `${i * 1.7}s` }}>
            {[0, 26].map((dx) => (
              <ellipse key={dx} cx={x + dx} cy={y} rx="8" ry="6" fill="var(--bd-eyes)" />
            ))}
            {[0, 26].map((dx) => (
              <rect key={`p${dx}`} x={x + dx - 1} y={y - 5} width="2" height="10" fill="#120f0d" />
            ))}
          </g>
        ))}
      </svg>
      <div className="cat-backdrop-paws" />
    </div>
  );
}

const CatBackdrop = memo(CatBackdropImpl);
export default CatBackdrop;
