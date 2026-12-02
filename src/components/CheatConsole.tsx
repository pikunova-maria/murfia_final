// Секретная консоль. Открывается сочетанием Ctrl+Shift+` (ё/Ъ на русской раскладке тоже работает)
// или набором слова «monakhov» вне полей ввода. Команды выполняет сервер (см. server/cheats.js).
import { useEffect, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { api } from '../lib/api';
import { sfx } from '../lib/sound';
import { useGameStore } from '../store/gameStore';
import Modal from './Modal';

const SECRET = 'monakhov';

export default function CheatConsole() {
  const [open, setOpen] = useState(false);
  const [cmd, setCmd] = useState('');
  const [log, setLog] = useState<{ ok: boolean; text: string }[]>([{ ok: true, text: 'Секретная консоль. Мяу.' }]);
  const [emperor, setEmperor] = useState(false);
  const profile = useGameStore((s) => s.profile);
  const inputRef = useRef<HTMLInputElement>(null);
  const hist = useRef<string[]>([]);
  const histPos = useRef(-1);

  useEffect(() => {
    let typed = '';
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey && e.shiftKey && (e.code === 'Backquote' || e.key === '`' || e.key === '~')) {
        e.preventDefault();
        setOpen((o) => !o);
        return;
      }
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable)) { typed = ''; return; }
      if (e.key.length === 1) {
        typed = (typed + e.key.toLowerCase()).slice(-SECRET.length);
        if (typed === SECRET) { typed = ''; setOpen(true); }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  useEffect(() => { if (open) setTimeout(() => inputRef.current?.focus(), 50); }, [open]);

  const run = async () => {
    const c = cmd.trim();
    if (!c) return;
    hist.current.unshift(c);
    histPos.current = -1;
    setCmd('');
    setLog((l) => [...l, { ok: true, text: `> ${c}` }]);
    try {
      const r = await api.cheat(c);
      setLog((l) => [...l, { ok: true, text: r.message }]);
      if (r.coins != null) sfx('coin');
      if (r.effect === 'emperor') { setOpen(false); setEmperor(true); sfx('bonus'); }
    } catch (e) {
      setLog((l) => [...l, { ok: false, text: (e as Error).message }]);
    }
  };

  const onKeyDown = (e: ReactKeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowUp' && hist.current.length) {
      e.preventDefault();
      histPos.current = Math.min(histPos.current + 1, hist.current.length - 1);
      setCmd(hist.current[histPos.current]);
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      histPos.current = Math.max(histPos.current - 1, -1);
      setCmd(histPos.current >= 0 ? hist.current[histPos.current] : '');
    }
  };

  if (!profile) return null;
  return (
    <>
      <AnimatePresence>
        {open && (
          <Modal key="console" title="🖥️ Секретная консоль" onClose={() => setOpen(false)} wide>
            <div className="h-56 space-y-1 overflow-y-auto rounded-xl bg-black p-3 font-mono text-sm text-green-400" aria-live="polite">
              {log.map((l, i) => (
                <div key={i} className={l.ok ? '' : 'text-red-400'}>{l.text}</div>
              ))}
            </div>
            <form className="mt-2 flex gap-2" onSubmit={(e) => { e.preventDefault(); void run(); }}>
              <input
                ref={inputRef}
                className="input font-mono !py-2"
                value={cmd}
                autoComplete="off"
                spellCheck={false}
                placeholder="/команда"
                onChange={(e) => setCmd(e.target.value)}
                onKeyDown={onKeyDown}
              />
              <button className="btn-primary" disabled={!cmd.trim()}>⏎</button>
            </form>
            <p className="mt-2 text-xs font-bold opacity-60">Закрыть: Esc или Ctrl+Shift+`</p>
          </Modal>
        )}
        {emperor && (
          <motion.div
            key="emperor"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setEmperor(false)}
            className="fixed inset-0 z-[80] flex cursor-pointer flex-col items-center justify-center gap-4 overflow-y-auto bg-black/90 p-4"
          >
            <motion.h2
              initial={{ y: -20, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              className="hero-title text-center text-4xl font-bold sm:text-6xl"
            >
              👑 IVAN EMPEROR 👑
            </motion.h2>
            <div className="flex w-full max-w-4xl flex-wrap items-start justify-center gap-4">
              <motion.img
                initial={{ x: -80, opacity: 0, rotate: -4 }}
                animate={{ x: 0, opacity: 1, rotate: 0 }}
                transition={{ delay: 0.15 }}
                src="/cheats/emperor-horse.jpg"
                alt="Император на коне"
                className="max-h-[70vh] min-w-0 flex-1 rounded-xl border-4 border-gold object-contain shadow-2xl"
                style={{ maxWidth: '46%' }}
              />
              <motion.img
                initial={{ x: 80, opacity: 0, rotate: 4 }}
                animate={{ x: 0, opacity: 1, rotate: 0 }}
                transition={{ delay: 0.3 }}
                src="/cheats/emperor-throne.jpg"
                alt="Император на троне"
                className="max-h-[70vh] min-w-0 flex-1 rounded-xl border-4 border-gold object-contain shadow-2xl"
                style={{ maxWidth: '46%' }}
              />
            </div>
            <p className="text-sm font-bold text-cream/70">Нажми, чтобы закрыть</p>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
