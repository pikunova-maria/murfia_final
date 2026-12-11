// «Ежедневный бонус»: показывается при первом входе за день.
import { useEffect } from 'react';
import { sfx } from '../lib/sound';
import { useGameStore } from '../store/gameStore';
import Modal from './Modal';

export default function DailyBonusModal() {
  const n = useGameStore((s) => s.dailyBonus);
  const set = useGameStore((s) => s.setDailyBonus);
  useEffect(() => { sfx('bonus'); }, []);
  return (
    <Modal onClose={() => set(0)} title="🎁 Ежедневный бонус">
      <div className="text-center">
        <div className="animate-float text-7xl">🐱</div>
        <p className="mt-2 text-4xl font-black text-paw-700 dark:text-moon">+{n} 🪙</p>
        <p className="mt-2 font-bold opacity-80">Мурр! Заходи каждый день — мяу-коины ждут. Их можно тратить в магазине и на ставки.</p>
        <button className="btn-primary mt-4 w-full text-lg" onClick={() => set(0)}>Забрать 🐾</button>
      </div>
    </Modal>
  );
}
