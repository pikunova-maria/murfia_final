// Универсальное модальное окно: Esc/клик по фону закрывают, звуки открытия/закрытия, фокус-ловушка не нужна.
import { useEffect, type ReactNode } from 'react';
import { motion } from 'framer-motion';
import { sfx } from '../lib/sound';
import { cn } from '../lib/cn';

interface Props {
  title?: string;
  onClose: () => void;
  children: ReactNode;
  wide?: boolean;
  className?: string;
}

export default function Modal({ title, onClose, children, wide, className }: Props) {
  useEffect(() => {
    sfx('modalOpen');
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => { window.removeEventListener('keydown', onKey); sfx('modalClose'); };
  }, [onClose]);

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={title}
      className="fixed inset-0 z-[70] flex overflow-y-auto bg-black/65 p-3 backdrop-blur-sm"
    >
      <motion.div
        initial={{ y: 24, scale: 0.96, opacity: 0 }}
        animate={{ y: 0, scale: 1, opacity: 1 }}
        exit={{ y: 24, scale: 0.96, opacity: 0 }}
        onClick={(e) => e.stopPropagation()}
        className={cn('card m-auto w-full !p-5', wide ? 'max-w-3xl' : 'max-w-md', className)}
      >
        <div className="mb-3 flex items-center justify-between gap-2">
          {title && <h2 className="text-2xl font-black">{title}</h2>}
          <button type="button" className="btn-ghost ml-auto !px-3 !py-1" onClick={onClose} aria-label="Закрыть">✕</button>
        </div>
        {children}
      </motion.div>
    </motion.div>
  );
}
