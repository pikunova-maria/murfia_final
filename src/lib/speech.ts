// Озвучка реплик ведущего «Мурфия-ТВ» синтезом речи браузера (если он есть).
import { useSettings } from './settings';

/** Убираем эмодзи и служебные значки, чтобы синтезатор не зачитывал их названия */
const clean = (t: string) =>
  t.replace(/[\u{1F000}-\u{1FFFF}\u{2600}-\u{27BF}\u{FE0F}\u{200D}]/gu, '').replace(/\s+/g, ' ').trim();

export function speak(text: string) {
  const s = useSettings.getState();
  if (!s.narratorVoice || s.muted || s.masterVolume <= 0) return;
  try {
    const synth = window.speechSynthesis;
    if (!synth) return;
    const t = clean(text);
    if (!t) return;
    synth.cancel();
    const u = new SpeechSynthesisUtterance(t);
    u.lang = 'ru-RU';
    u.rate = 0.95;
    u.pitch = 1.05;
    u.volume = s.masterVolume;
    synth.speak(u);
  } catch { /* озвучка — приятный бонус, не обязанность */ }
}

export function stopSpeaking() {
  try { window.speechSynthesis?.cancel(); } catch { /* ignore */ }
}
