// Настройки клиента: звук, тема, размер текста, анимации. Хранятся в localStorage (если доступен).
// Тема интерфейса (светлая/тёмная) НЕ связана с игровой ночью: стол сам рисует день/ночь по фазе игры.
import { create } from 'zustand';

export type ThemeMode = 'auto' | 'light' | 'dark';
export type TextScale = 'sm' | 'md' | 'lg';

export interface SettingsData {
  theme: ThemeMode;
  /** Общий «выключить звук» (кнопка 🔊 в шапке) */
  muted: boolean;
  /** Мастер-громкость 0…1 */
  masterVolume: number;
  uiSounds: boolean;
  gameSounds: boolean;
  chatSounds: boolean;
  /** Тихий режим: звучат только критичные события (твоя смерть, начало голосования) */
  quietMode: boolean;
  /** Озвучивать реплики ведущего «Мурфия-ТВ» синтезом речи */
  narratorVoice: boolean;
  textScale: TextScale;
  reduceMotion: boolean;
  /** Карточки приближаются при наведении мыши */
  hoverZoom: boolean;
  /** Подсказки новичку */
  hints: boolean;
  confirmLeave: boolean;
  /** «Мяу»-пузыри над котами */
  showBubbles: boolean;
  /** Громкость голосового чата 0…1 */
  voiceVolume: number;
}

const prefersReducedMotion = (): boolean => {
  try { return window.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch { return false; }
};

export const DEFAULT_SETTINGS: SettingsData = {
  theme: 'auto',
  muted: false,
  masterVolume: 0.7,
  uiSounds: true,
  gameSounds: true,
  chatSounds: true,
  quietMode: false,
  narratorVoice: true,
  textScale: 'md',
  reduceMotion: false,
  hoverZoom: true,
  hints: true,
  confirmLeave: true,
  showBubbles: true,
  voiceVolume: 1,
};

const KEY = 'murfia.settings';

function load(): SettingsData {
  const base = { ...DEFAULT_SETTINGS, reduceMotion: prefersReducedMotion() };
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) return { ...base, ...(JSON.parse(raw) as Partial<SettingsData>) };
    // совместимость со старым флагом «без звука»
    if (localStorage.getItem('murfia.muted') === '1') base.muted = true;
  } catch { /* приватный режим */ }
  return base;
}

function save(data: SettingsData) {
  try { localStorage.setItem(KEY, JSON.stringify(data)); } catch { /* ignore */ }
}

/** Применить настройки к странице: тема, размер текста, анимации */
export function applySettings(d: SettingsData) {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  let dark = d.theme === 'dark';
  if (d.theme === 'auto') {
    try { dark = window.matchMedia('(prefers-color-scheme: dark)').matches; } catch { dark = false; }
  }
  root.classList.toggle('dark', dark);
  root.style.fontSize = d.textScale === 'sm' ? '14px' : d.textScale === 'lg' ? '18px' : '16px';
  root.dataset.motion = d.reduceMotion ? 'reduced' : 'full';
  root.dataset.zoom = d.hoverZoom ? 'on' : 'off';
}

interface SettingsStore extends SettingsData {
  set: (patch: Partial<SettingsData>) => void;
  reset: () => void;
}

const pickData = (s: SettingsStore): SettingsData => {
  const { set: _set, reset: _reset, ...data } = s;
  void _set; void _reset;
  return data;
};

export const useSettings = create<SettingsStore>()((set, get) => ({
  ...load(),
  set: (patch) => {
    set(patch);
    const data = pickData(get());
    save(data);
    applySettings(data);
  },
  reset: () => {
    set({ ...DEFAULT_SETTINGS, reduceMotion: prefersReducedMotion() });
    const data = pickData(get());
    save(data);
    applySettings(data);
  },
}));

/** Вызвать один раз при старте: применить тему и следить за системной темой в режиме «авто» */
export function initSettings() {
  applySettings(pickData(useSettings.getState()));
  try {
    window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => {
      if (useSettings.getState().theme === 'auto') applySettings(pickData(useSettings.getState()));
    });
  } catch { /* старые браузеры */ }
}
