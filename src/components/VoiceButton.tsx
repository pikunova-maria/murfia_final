// Кнопка голосового чата: войти в голосовой канал комнаты, выключить микрофон.
import { useGameStore } from '../store/gameStore';
import { voice, useVoice } from '../lib/voice';
import { cn } from '../lib/cn';

export default function VoiceButton({ className }: { className?: string }) {
  const profile = useGameStore((s) => s.profile);
  const pushToast = useGameStore((s) => s.pushToast);
  const tutorial = useGameStore((s) => !!s.view?.tutorial);
  const { active, starting, micMuted, peers } = useVoice();
  if (!profile || tutorial) return null;

  const toggle = async () => {
    if (active) { voice.stop(); return; }
    try { await voice.start(profile.id); pushToast('🎙️ Ты в голосовом чате. Ночью живые молчат — шепчется только банда', 'good'); }
    catch (e) { pushToast((e as Error).message, 'error'); }
  };

  return (
    <span className={cn('inline-flex items-center gap-1', className)}>
      <button
        type="button"
        className={cn('btn-ghost !px-3 !py-1.5', active && '!bg-green-500/80 !text-white')}
        disabled={starting}
        onClick={() => void toggle()}
        title={active ? `Выйти из голосового чата (в канале ещё: ${peers.length})` : 'Голосовой чат'}
        aria-pressed={active}
      >
        {starting ? '⏳' : '🎙️'}{active && <span className="text-xs">{peers.length + 1}</span>}
      </button>
      {active && (
        <button
          type="button"
          className={cn('btn-ghost !px-3 !py-1.5', micMuted && '!bg-red-500 !text-white')}
          onClick={() => voice.setMicMuted(!micMuted)}
          aria-pressed={micMuted}
          title={micMuted ? 'Включить микрофон' : 'Выключить микрофон'}
        >
          {micMuted ? '🔇' : '🎤'}
        </button>
      )}
    </span>
  );
}
