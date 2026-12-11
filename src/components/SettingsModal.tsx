// Настройки: звук, вид, игра, аккаунт. Тема интерфейса не зависит от игровой ночи.
import { logout } from '../lib/session';
import { useSettings, type TextScale, type ThemeMode } from '../lib/settings';
import { sfxPreview } from '../lib/sound';
import { cn } from '../lib/cn';
import { useGameStore } from '../store/gameStore';
import Modal from './Modal';

function Toggle({ label, hint, value, onChange }: { label: string; hint?: string; value: boolean; onChange: (v: boolean) => void }) {
  return (
    <div className="flex items-center justify-between gap-3 py-1.5">
      <div className="min-w-0">
        <div className="text-sm font-extrabold">{label}</div>
        {hint && <div className="text-xs font-bold opacity-70">{hint}</div>}
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={value}
        aria-label={label}
        data-nosfx
        onClick={() => onChange(!value)}
        className={cn('relative h-7 w-12 shrink-0 rounded-full transition', value ? 'bg-paw-600' : 'bg-ink/20 dark:bg-white/25')}
      >
        <span className={cn('absolute top-0.5 h-6 w-6 rounded-full bg-white shadow transition-all', value ? 'left-[1.4rem]' : 'left-0.5')} />
      </button>
    </div>
  );
}

function Seg<T extends string>({ value, options, onChange }: { value: T; options: [T, string][]; onChange: (v: T) => void }) {
  return (
    <div className="flex gap-1.5">
      {options.map(([v, label]) => (
        <button key={v} type="button" onClick={() => onChange(v)} aria-pressed={value === v}
          className={cn('flex-1 !px-2 !py-1.5 text-sm', value === v ? 'btn-primary' : 'btn-ghost')}>{label}</button>
      ))}
    </div>
  );
}

export default function SettingsModal() {
  const s = useSettings();
  const close = useGameStore((st) => st.setSettingsOpen);
  const inProfile = useGameStore((st) => !!st.profile);
  const h = (t: string) => <h3 className="mb-1 mt-4 text-lg font-black first:mt-0">{t}</h3>;

  return (
    <Modal title="⚙️ Настройки" onClose={() => close(false)}>
      <div className="max-h-[70vh] overflow-y-auto pr-1">
        {h('🔊 Звук')}
        <label className="block py-1.5 text-sm font-extrabold">
          Мастер-громкость: {Math.round(s.masterVolume * 100)}%
          <input type="range" min={0} max={100} value={Math.round(s.masterVolume * 100)}
            onChange={(e) => s.set({ masterVolume: Number(e.target.value) / 100 })}
            onPointerUp={sfxPreview} onKeyUp={sfxPreview}
            className="mt-1 w-full accent-paw-600" />
        </label>
        <label className="block py-1.5 text-sm font-extrabold">
          🎙️ Громкость голосового чата: {Math.round(s.voiceVolume * 100)}%
          <input type="range" min={0} max={100} value={Math.round(s.voiceVolume * 100)}
            onChange={(e) => s.set({ voiceVolume: Number(e.target.value) / 100 })}
            className="mt-1 w-full accent-paw-600" />
        </label>
        <Toggle label="Без звука" value={s.muted} onChange={(v) => s.set({ muted: v })} />
        <Toggle label="Звуки интерфейса" hint="тик при наведении, клик, шелест карты" value={s.uiSounds} onChange={(v) => s.set({ uiSounds: v })} />
        <Toggle label="Игровые звуки" hint="раздача, ночь, день, голосование, победа" value={s.gameSounds} onChange={(v) => s.set({ gameSounds: v })} />
        <Toggle label="Звуки чата" hint="сообщения и упоминания @ник" value={s.chatSounds} onChange={(v) => s.set({ chatSounds: v })} />
        <Toggle label="Тихий режим" hint="только твоя смерть и начало голосования" value={s.quietMode} onChange={(v) => s.set({ quietMode: v })} />
        <Toggle label="Озвучка ведущего «Мурфия-ТВ»" value={s.narratorVoice} onChange={(v) => s.set({ narratorVoice: v })} />

        {h('🎨 Вид')}
        <div className="py-1.5">
          <div className="mb-1 text-sm font-extrabold">Тема интерфейса</div>
          <Seg<ThemeMode> value={s.theme} onChange={(v) => s.set({ theme: v })} options={[['auto', '🖥 Авто'], ['light', '☀️ Светлая'], ['dark', '🌙 Тёмная']]} />
          <p className="mt-1 text-xs font-bold opacity-70">Тема не зависит от игровой ночи: стол сам становится ночным, а панели остаются в выбранной теме.</p>
        </div>
        <div className="py-1.5">
          <div className="mb-1 text-sm font-extrabold">Размер текста</div>
          <Seg<TextScale> value={s.textScale} onChange={(v) => s.set({ textScale: v })} options={[['sm', 'Мелкий'], ['md', 'Обычный'], ['lg', 'Крупный']]} />
        </div>
        <Toggle label="Меньше анимаций" value={s.reduceMotion} onChange={(v) => s.set({ reduceMotion: v })} />
        <Toggle label="Приближать карточки при наведении" value={s.hoverZoom} onChange={(v) => s.set({ hoverZoom: v })} />
        <Toggle label="«Мяу»-пузыри над котами" value={s.showBubbles} onChange={(v) => s.set({ showBubbles: v })} />
        <Toggle label="Подсказки новичку" value={s.hints} onChange={(v) => s.set({ hints: v })} />

        {h('🎮 Игра')}
        <Toggle label="Спрашивать при выходе из партии" value={s.confirmLeave} onChange={(v) => s.set({ confirmLeave: v })} />

        {h('👤 Аккаунт')}
        <div className="flex gap-2">
          <button className="btn-ghost flex-1" onClick={() => s.reset()}>↩️ Сбросить настройки</button>
          {inProfile && <button className="btn-danger flex-1" onClick={() => { close(false); logout(); }}>🚪 Выйти</button>}
        </div>
      </div>
    </Modal>
  );
}
