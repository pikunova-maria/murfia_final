// Звуки на Web Audio API без аудиофайлов. Три категории (в настройках у каждой свой тумблер):
//   ui   — интерфейс: тихий «тик» при наведении, клик, переключение вкладок, шелест карты в окне роли
//   game — игровые события: раздача, ночь, день, голосование, изгнание, смерть, победа, тик таймера
//   chat — социальные: сообщения, упоминание @ник (отдельный заметный сигнал)
// Тихий режим пропускает всё, кроме критичных событий (твоя смерть, начало голосования).
import { useSettings } from './settings';

type WinWithWebkit = Window & { webkitAudioContext?: typeof AudioContext };
type Cat = 'ui' | 'game' | 'chat';

export type SfxName =
  | 'hover' | 'click' | 'tab' | 'modalOpen' | 'modalClose' | 'error' | 'reaction'
  | 'cardFlip' | 'night' | 'day' | 'nightAction' | 'voteStart' | 'voteAccepted'
  | 'exile' | 'death' | 'winTown' | 'winMafia' | 'lose' | 'tick' | 'duelHit' | 'duelWin'
  | 'coin' | 'bonus' | 'purr' | 'meow' | 'chime'
  | 'chat' | 'mention';

let ctx: AudioContext | null = null;
let master: GainNode | null = null;

function ensure(): { c: AudioContext; out: GainNode } | null {
  try {
    if (!ctx) {
      const Ctor = window.AudioContext || (window as WinWithWebkit).webkitAudioContext;
      if (!Ctor) return null;
      ctx = new Ctor();
      master = ctx.createGain();
      master.connect(ctx.destination);
    }
    if (ctx.state === 'suspended') void ctx.resume();
    return master ? { c: ctx, out: master } : null;
  } catch {
    return null;
  }
}

// Браузер разрешает звук только после жеста пользователя
if (typeof document !== 'undefined') {
  document.addEventListener('pointerdown', () => { ensure(); }, { once: true });
}

// ---------- примитивы ----------
interface Env { c: AudioContext; out: AudioNode }

function tone(e: Env, o: { f: number; to?: number; dur: number; type?: OscillatorType; gain?: number; at?: number; attack?: number }) {
  const { c, out } = e;
  const t0 = c.currentTime + (o.at ?? 0);
  const osc = c.createOscillator();
  osc.type = o.type ?? 'sine';
  osc.frequency.setValueAtTime(o.f, t0);
  if (o.to) osc.frequency.exponentialRampToValueAtTime(Math.max(20, o.to), t0 + o.dur);
  const g = c.createGain();
  const peak = o.gain ?? 0.2;
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(peak, t0 + (o.attack ?? 0.01));
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + o.dur);
  osc.connect(g).connect(out);
  osc.start(t0);
  osc.stop(t0 + o.dur + 0.05);
}

function noise(e: Env, o: { dur: number; gain?: number; type?: BiquadFilterType; f0: number; f1?: number; q?: number; at?: number; attack?: number }) {
  const { c, out } = e;
  const t0 = c.currentTime + (o.at ?? 0);
  const len = Math.max(1, Math.floor(c.sampleRate * o.dur));
  const buf = c.createBuffer(1, len, c.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
  const src = c.createBufferSource();
  src.buffer = buf;
  const f = c.createBiquadFilter();
  f.type = o.type ?? 'lowpass';
  f.Q.value = o.q ?? 0.8;
  f.frequency.setValueAtTime(o.f0, t0);
  if (o.f1) f.frequency.exponentialRampToValueAtTime(Math.max(20, o.f1), t0 + o.dur);
  const g = c.createGain();
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(o.gain ?? 0.15, t0 + (o.attack ?? 0.008));
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + o.dur);
  src.connect(f).connect(g).connect(out);
  src.start(t0);
  src.stop(t0 + o.dur + 0.05);
}

const notes = (e: Env, freqs: number[], step: number, o: { dur: number; type?: OscillatorType; gain?: number }) =>
  freqs.forEach((f, i) => tone(e, { f, at: i * step, dur: o.dur, type: o.type ?? 'triangle', gain: o.gain ?? 0.2 }));

/** «Мурчание»: шум через полосовой фильтр и дрожание ~25 Гц */
function purr(e: Env, duration = 1) {
  const { c, out } = e;
  const t0 = c.currentTime;
  const len = Math.floor(c.sampleRate * duration);
  const buf = c.createBuffer(1, len, c.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
  const src = c.createBufferSource();
  src.buffer = buf;
  const band = c.createBiquadFilter();
  band.type = 'bandpass'; band.frequency.value = 140; band.Q.value = 1.2;
  const trem = c.createGain(); trem.gain.value = 0.5;
  const lfo = c.createOscillator(); lfo.frequency.value = 25;
  const depth = c.createGain(); depth.gain.value = 0.5;
  lfo.connect(depth).connect(trem.gain);
  const env = c.createGain();
  env.gain.setValueAtTime(0.0001, t0);
  env.gain.exponentialRampToValueAtTime(0.4, t0 + 0.15);
  env.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);
  src.connect(band).connect(trem).connect(env).connect(out);
  src.start(t0); lfo.start(t0);
  src.stop(t0 + duration); lfo.stop(t0 + duration);
}

/** «Мяу»: пила с подъёмом/спадом тона и формантным фильтром */
function meow(e: Env, pitch = 1) {
  const { c, out } = e;
  const t0 = c.currentTime;
  const dur = 0.7;
  const osc = c.createOscillator();
  osc.type = 'sawtooth';
  osc.frequency.setValueAtTime(420 * pitch, t0);
  osc.frequency.linearRampToValueAtTime(820 * pitch, t0 + 0.22);
  osc.frequency.exponentialRampToValueAtTime(380 * pitch, t0 + dur);
  const formant = c.createBiquadFilter();
  formant.type = 'bandpass'; formant.Q.value = 4;
  formant.frequency.setValueAtTime(700, t0);
  formant.frequency.linearRampToValueAtTime(1800, t0 + 0.25);
  formant.frequency.linearRampToValueAtTime(900, t0 + dur);
  const env = c.createGain();
  env.gain.setValueAtTime(0.0001, t0);
  env.gain.exponentialRampToValueAtTime(0.3, t0 + 0.08);
  env.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(formant).connect(env).connect(out);
  osc.start(t0); osc.stop(t0 + dur);
}

// ---------- каталог звуков ----------
interface Def { cat: Cat; critical?: boolean; play: (e: Env, pitch: number) => void }

const DEFS: Record<SfxName, Def> = {
  // — интерфейс: коротко и тихо —
  hover: { cat: 'ui', play: (e) => tone(e, { f: 1900, dur: 0.025, type: 'sine', gain: 0.018, attack: 0.003 }) },
  click: {
    cat: 'ui',
    play: (e) => { tone(e, { f: 520, to: 330, dur: 0.05, type: 'square', gain: 0.045, attack: 0.002 }); noise(e, { dur: 0.03, type: 'highpass', f0: 3000, gain: 0.04 }); },
  },
  tab: { cat: 'ui', play: (e) => noise(e, { dur: 0.09, type: 'bandpass', f0: 900, f1: 1800, q: 0.7, gain: 0.09, attack: 0.02 }) },
  modalOpen: { cat: 'ui', play: (e) => noise(e, { dur: 0.18, type: 'lowpass', f0: 900, f1: 4200, gain: 0.16, attack: 0.03 }) },
  modalClose: { cat: 'ui', play: (e) => noise(e, { dur: 0.14, type: 'lowpass', f0: 3800, f1: 700, gain: 0.12, attack: 0.02 }) },
  error: { cat: 'ui', play: (e) => { tone(e, { f: 220, to: 150, dur: 0.16, type: 'square', gain: 0.06 }); } },
  reaction: { cat: 'ui', play: (e) => tone(e, { f: 700, to: 1100, dur: 0.09, type: 'sine', gain: 0.1 }) },

  // — игровые события —
  cardFlip: {
    cat: 'game',
    play: (e) => {
      noise(e, { dur: 0.22, type: 'bandpass', f0: 1200, f1: 3200, q: 0.6, gain: 0.2, attack: 0.02 });
      noise(e, { dur: 0.05, type: 'highpass', f0: 2500, gain: 0.12, at: 0.2 });
      tone(e, { f: 360, to: 600, dur: 0.12, type: 'triangle', gain: 0.08, at: 0.22 });
    },
  },
  night: {
    cat: 'game',
    play: (e) => {
      notes(e, [494, 392, 330, 247], 0.28, { dur: 0.7, type: 'sine', gain: 0.14 });
      tone(e, { f: 110, dur: 1.4, type: 'sine', gain: 0.08, attack: 0.3 });
    },
  },
  day: {
    cat: 'game',
    play: (e) => {
      notes(e, [523, 659, 784, 1047], 0.13, { dur: 0.5, type: 'triangle', gain: 0.16 });
      [2400, 3000, 2700].forEach((f, i) => tone(e, { f, to: f * 1.25, dur: 0.07, type: 'sine', gain: 0.04, at: 0.55 + i * 0.12 }));
    },
  },
  nightAction: {
    cat: 'game',
    play: (e) => { noise(e, { dur: 0.3, type: 'bandpass', f0: 500, f1: 2200, q: 1, gain: 0.12, attack: 0.1 }); tone(e, { f: 880, dur: 0.12, type: 'sine', gain: 0.08, at: 0.2 }); },
  },
  voteStart: {
    cat: 'game', critical: true,
    play: (e) => {
      tone(e, { f: 196, dur: 1.1, type: 'sine', gain: 0.3, attack: 0.02 });
      tone(e, { f: 392, dur: 0.8, type: 'triangle', gain: 0.1, attack: 0.02 });
      [0.35, 0.6].forEach((at) => { tone(e, { f: 120, to: 70, dur: 0.14, type: 'sine', gain: 0.25, at }); });
    },
  },
  voteAccepted: { cat: 'game', play: (e) => { tone(e, { f: 520, to: 880, dur: 0.1, type: 'triangle', gain: 0.16 }); tone(e, { f: 1320, dur: 0.1, type: 'sine', gain: 0.07, at: 0.08 }); } },
  exile: {
    cat: 'game',
    play: (e) => { notes(e, [440, 349, 262], 0.16, { dur: 0.35, type: 'triangle', gain: 0.18 }); tone(e, { f: 100, to: 50, dur: 0.5, type: 'sine', gain: 0.25, at: 0.45 }); },
  },
  death: {
    cat: 'game',
    play: (e) => { tone(e, { f: 330, to: 110, dur: 0.9, type: 'sawtooth', gain: 0.1, attack: 0.05 }); meow(e, 0.6); },
  },
  winTown: { cat: 'game', play: (e) => notes(e, [523, 659, 784, 1047, 1319], 0.12, { dur: 0.45, type: 'triangle', gain: 0.2 }) },
  winMafia: { cat: 'game', play: (e) => { notes(e, [220, 262, 311], 0.18, { dur: 0.9, type: 'sawtooth', gain: 0.08 }); tone(e, { f: 82, dur: 1.4, type: 'sine', gain: 0.2 }); } },
  lose: { cat: 'game', play: (e) => notes(e, [392, 349, 311, 262], 0.2, { dur: 0.5, type: 'triangle', gain: 0.14 }) },
  tick: { cat: 'game', play: (e) => tone(e, { f: 980, to: 760, dur: 0.045, type: 'sine', gain: 0.1, attack: 0.002 }) },
  duelHit: {
    cat: 'game',
    play: (e) => { noise(e, { dur: 0.1, type: 'lowpass', f0: 600, gain: 0.3 }); tone(e, { f: 140, to: 60, dur: 0.18, type: 'sine', gain: 0.25 }); },
  },
  duelWin: { cat: 'game', play: (e) => notes(e, [659, 880, 1175], 0.09, { dur: 0.3, type: 'triangle', gain: 0.17 }) },
  coin: { cat: 'game', play: (e) => { tone(e, { f: 1318, dur: 0.12, type: 'square', gain: 0.05 }); tone(e, { f: 1760, dur: 0.28, type: 'square', gain: 0.05, at: 0.08 }); } },
  bonus: { cat: 'game', play: (e) => { notes(e, [523, 659, 784, 1047, 1319, 1568], 0.08, { dur: 0.4, type: 'triangle', gain: 0.16 }); } },
  purr: { cat: 'game', play: (e) => purr(e, 0.9) },
  meow: { cat: 'game', play: (e, p) => meow(e, p) },
  chime: { cat: 'game', play: (e) => notes(e, [660, 880], 0.14, { dur: 0.35, type: 'triangle', gain: 0.18 }) },

  // — социальные —
  chat: { cat: 'chat', play: (e) => tone(e, { f: 640, to: 820, dur: 0.07, type: 'sine', gain: 0.07 }) },
  mention: {
    cat: 'chat',
    play: (e) => { tone(e, { f: 1319, dur: 0.18, type: 'triangle', gain: 0.22 }); tone(e, { f: 1976, dur: 0.3, type: 'triangle', gain: 0.22, at: 0.14 }); tone(e, { f: 1319, dur: 0.3, type: 'sine', gain: 0.1, at: 0.3 }); },
  },
};

const lastPlayed = new Map<SfxName, number>();
/** Не чаще, чем раз в N мс (чтобы «тик» наведения не трещал) */
const MIN_GAP: Partial<Record<SfxName, number>> = { hover: 90, click: 40, chat: 120, tick: 300, reaction: 80 };

/**
 * Воспроизвести звук. critical: переопределить «критичность» для тихого режима
 * (например, смерть другого кота не критична, а твоя — да).
 */
export function sfx(name: SfxName, opts: { pitch?: number; critical?: boolean } = {}): void {
  const s = useSettings.getState();
  if (s.muted || s.masterVolume <= 0) return;
  const def = DEFS[name];
  if (!def) return;
  if (def.cat === 'ui' && !s.uiSounds) return;
  if (def.cat === 'game' && !s.gameSounds) return;
  if (def.cat === 'chat' && !s.chatSounds) return;
  const critical = opts.critical ?? def.critical ?? false;
  if (s.quietMode && !critical) return;

  const now = Date.now();
  const gap = MIN_GAP[name] ?? 0;
  if (gap && now - (lastPlayed.get(name) ?? 0) < gap) return;
  lastPlayed.set(name, now);

  const a = ensure();
  if (!a) return;
  a.out.gain.value = s.masterVolume;
  try { def.play({ c: a.c, out: a.out }, opts.pitch ?? 1); } catch { /* звук — не критично */ }
}

/** Для проверки громкости в настройках: звук, который слышно всегда, кроме полного выключения */
export function sfxPreview() {
  sfx('chime', { critical: true });
}
