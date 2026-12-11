// Голосовой чат на WebRTC (mesh: каждый с каждым). Сервер только пересылает сигналы.
// Кто кого слышит (ночью — только банда, призраки — только призраки) решает policy: см. hooks/useVoice.ts.
import { create } from 'zustand';
import type { VoiceSignal } from '../../shared/types';
import { api } from './api';

const ICE: RTCConfiguration = { iceServers: [{ urls: ['stun:stun.l.google.com:19302', 'stun:stun1.l.google.com:19302'] }] };

interface VoiceStore {
  active: boolean;
  starting: boolean;
  /** Мой микрофон выключен вручную */
  micMuted: boolean;
  peers: string[];
  speaking: Record<string, boolean>;
  error: string | null;
}
export const useVoice = create<VoiceStore>()(() => ({
  active: false, starting: false, micMuted: false, peers: [], speaking: {}, error: null,
}));

interface Peer {
  pc: RTCPeerConnection;
  audio: HTMLAudioElement;
  pending: unknown[];
  remoteSet: boolean;
  analyser?: AnalyserNode;
}

class VoiceChat {
  private stream: MediaStream | null = null;
  private peers = new Map<string, Peer>();
  private ctx: AudioContext | null = null;
  private meter: ReturnType<typeof setInterval> | null = null;
  private myId = '';
  private myAnalyser: AnalyserNode | null = null;
  /** Политика от игровой фазы */
  private allowSend = true;
  private muted = new Set<string>();
  private volume = 1;

  async start(myId: string): Promise<void> {
    if (useVoice.getState().active || useVoice.getState().starting) return;
    useVoice.setState({ starting: true, error: null });
    try {
      if (!navigator.mediaDevices?.getUserMedia) throw new Error('Браузер не даёт доступ к микрофону (нужен https или localhost)');
      this.stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
      });
      this.myId = myId;
      this.applyMic();
      this.startMeter();
      const { peers } = await api.voiceJoin();
      useVoice.setState({ active: true, starting: false, peers: [] });
      // вошедший звонит тем, кто уже в канале
      for (const id of peers) void this.connect(id, true);
    } catch (e) {
      this.cleanup();
      const err = e as Error & { name?: string };
      const msg = err.name === 'NotAllowedError' ? 'Нет доступа к микрофону — разреши его в браузере' : err.name === 'NotFoundError' ? 'Микрофон не найден' : err.message;
      useVoice.setState({ active: false, starting: false, error: msg });
      throw new Error(msg);
    }
  }

  stop(notify = true) {
    if (notify && useVoice.getState().active) api.voiceLeave();
    this.cleanup();
    useVoice.setState({ active: false, starting: false, peers: [], speaking: {} });
  }

  private cleanup() {
    if (this.meter) clearInterval(this.meter);
    this.meter = null;
    for (const id of [...this.peers.keys()]) this.drop(id);
    this.stream?.getTracks().forEach((t) => t.stop());
    this.stream = null;
    this.myAnalyser = null;
    void this.ctx?.close().catch(() => undefined);
    this.ctx = null;
  }

  private ensureCtx(): AudioContext | null {
    if (!this.ctx) {
      try { this.ctx = new (window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext)(); } catch { return null; }
    }
    return this.ctx;
  }

  private analyse(stream: MediaStream): AnalyserNode | undefined {
    const c = this.ensureCtx();
    if (!c) return undefined;
    try {
      const a = c.createAnalyser();
      a.fftSize = 512;
      c.createMediaStreamSource(stream).connect(a);
      return a;
    } catch { return undefined; }
  }

  private startMeter() {
    if (this.stream) this.myAnalyser = this.analyse(this.stream) ?? null;
    const buf = new Uint8Array(256);
    const level = (a?: AnalyserNode | null) => {
      if (!a) return false;
      a.getByteTimeDomainData(buf);
      let peak = 0;
      for (let i = 0; i < buf.length; i++) peak = Math.max(peak, Math.abs(buf[i] - 128));
      return peak > 14;
    };
    this.meter = setInterval(() => {
      const next: Record<string, boolean> = {};
      const mineOn = this.allowSend && !useVoice.getState().micMuted;
      if (this.myId && mineOn && level(this.myAnalyser)) next[this.myId] = true;
      for (const [id, p] of this.peers) if (!this.muted.has(id) && level(p.analyser)) next[id] = true;
      const cur = useVoice.getState().speaking;
      const same = Object.keys(next).length === Object.keys(cur).length && Object.keys(next).every((k) => cur[k]);
      if (!same) useVoice.setState({ speaking: next });
    }, 150);
  }

  /** Создать соединение с игроком. initiator — вошедший звонит первым */
  private async connect(id: string, initiator: boolean) {
    this.drop(id, false);
    const pc = new RTCPeerConnection(ICE);
    const audio = new Audio();
    audio.autoplay = true;
    audio.volume = this.volume;
    audio.muted = this.muted.has(id);
    const peer: Peer = { pc, audio, pending: [], remoteSet: false };
    this.peers.set(id, peer);
    this.stream?.getTracks().forEach((t) => pc.addTrack(t, this.stream!));
    pc.onicecandidate = (e) => { if (e.candidate) api.voiceSignal(id, { type: 'ice', candidate: e.candidate.toJSON() }); };
    pc.ontrack = (e) => {
      audio.srcObject = e.streams[0];
      peer.analyser = this.analyse(e.streams[0]);
      void audio.play().catch(() => undefined);
    };
    pc.onconnectionstatechange = () => {
      if (pc.connectionState === 'failed' || pc.connectionState === 'closed') this.drop(id);
    };
    useVoice.setState((s) => ({ peers: s.peers.includes(id) ? s.peers : [...s.peers, id] }));
    if (initiator) {
      const offer = await pc.createOffer();
      await pc.setLocalDescription(offer);
      api.voiceSignal(id, { type: 'offer', sdp: offer.sdp ?? '' });
    }
  }

  private drop(id: string, update = true) {
    const p = this.peers.get(id);
    if (!p) return;
    this.peers.delete(id);
    p.pc.onicecandidate = null; p.pc.ontrack = null; p.pc.onconnectionstatechange = null;
    try { p.pc.close(); } catch { /* уже закрыто */ }
    p.audio.srcObject = null;
    if (update) useVoice.setState((s) => ({ peers: s.peers.filter((x) => x !== id) }));
  }

  /** Событие «кто-то вошёл/вышел» */
  onPeer(id: string, joined: boolean) {
    if (!useVoice.getState().active) return;
    if (!joined) this.drop(id);
    else this.drop(id); // новичок сам позвонит нам — ждём offer
  }

  async onSignal(from: string, data: VoiceSignal) {
    if (!useVoice.getState().active) return;
    try {
      if (data.type === 'offer') {
        await this.connect(from, false);
        const p = this.peers.get(from)!;
        await p.pc.setRemoteDescription({ type: 'offer', sdp: data.sdp });
        p.remoteSet = true;
        await this.flush(p);
        const answer = await p.pc.createAnswer();
        await p.pc.setLocalDescription(answer);
        api.voiceSignal(from, { type: 'answer', sdp: answer.sdp ?? '' });
      } else if (data.type === 'answer') {
        const p = this.peers.get(from);
        if (!p) return;
        await p.pc.setRemoteDescription({ type: 'answer', sdp: data.sdp });
        p.remoteSet = true;
        await this.flush(p);
      } else {
        const p = this.peers.get(from);
        if (!p) return;
        const cand = (data as { candidate?: RTCIceCandidateInit }).candidate;
        if (cand) {
          if (p.remoteSet) await p.pc.addIceCandidate(cand).catch(() => undefined);
          else p.pending.push(cand);
        }
      }
    } catch { /* сбой одного соединения не ломает остальные */ }
  }

  private async flush(p: Peer) {
    for (const c of p.pending.splice(0)) await p.pc.addIceCandidate(c as RTCIceCandidateInit).catch(() => undefined);
  }

  // ---------- управление звуком ----------
  private applyMic() {
    const on = this.allowSend && !useVoice.getState().micMuted;
    this.stream?.getAudioTracks().forEach((t) => { t.enabled = on; });
  }
  /** Можно ли мне сейчас говорить (по правилам фазы) */
  setAllowSend(v: boolean) { this.allowSend = v; this.applyMic(); }
  setMicMuted(v: boolean) { useVoice.setState({ micMuted: v }); this.applyMic(); }
  /** Кого сейчас не слышу (по правилам фазы) */
  setMutedPeers(ids: Set<string>) {
    this.muted = ids;
    for (const [id, p] of this.peers) p.audio.muted = ids.has(id);
  }
  setVolume(v: number) {
    this.volume = v;
    for (const p of this.peers.values()) p.audio.volume = v;
  }
}

export const voice = new VoiceChat();
