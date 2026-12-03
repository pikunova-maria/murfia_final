// Звуки интерфейса: тихий «тик» при наведении на кнопки и «клик» при нажатии.
// Делегирование событий на документе — компонентам ничего подключать не нужно.
// Не всё подряд: озвучиваются только button/[role=button]/a/select/label с классом, а не весь текст.
import { useEffect } from 'react';
import { sfx } from '../lib/sound';

const SEL = 'button, [role="button"], a[href], select, [data-sfx]';

export function useUiSounds() {
  useEffect(() => {
    let last: Element | null = null;
    const over = (e: PointerEvent) => {
      if (e.pointerType === 'touch') return;
      const el = (e.target as Element | null)?.closest?.(SEL) ?? null;
      if (el === last) return;
      last = el;
      if (el && !(el as HTMLButtonElement).disabled && !el.hasAttribute('data-nosfx')) sfx('hover');
    };
    const down = (e: PointerEvent) => {
      const el = (e.target as Element | null)?.closest?.(SEL);
      if (el && !(el as HTMLButtonElement).disabled && !el.hasAttribute('data-nosfx')) {
        sfx(el.getAttribute('data-sfx') === 'tab' ? 'tab' : 'click');
      }
    };
    document.addEventListener('pointerover', over, true);
    document.addEventListener('pointerdown', down, true);
    return () => {
      document.removeEventListener('pointerover', over, true);
      document.removeEventListener('pointerdown', down, true);
    };
  }, []);
}
