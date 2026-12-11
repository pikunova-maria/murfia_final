// ============================================================
// Голосовой чат (WebRTC). Сервер только пересылает сигналы (offer/answer/ICE) между участниками одной комнаты;
// сам звук идёт напрямую между игроками (mesh). Правила «кто кого слышит» (ночь, призраки) применяет клиент.
// ============================================================
import { GameError } from './errors.js';

export const MAX_VOICE = 12;

export class VoiceHub {
  /** @param {(playerId: string, event: string, payload: object) => void} emit */
  constructor(emit) {
    this.emit = emit;
    this.rooms = new Map();     // код комнаты → Set<id игрока>
    this.where = new Map();     // id игрока → код комнаты
  }

  /** Войти в голосовой канал комнаты. Возвращает id тех, кто уже там (им звонить будет вошедший). */
  join(code, id) {
    this.leave(id);
    let set = this.rooms.get(code);
    if (!set) this.rooms.set(code, (set = new Set()));
    if (set.size >= MAX_VOICE) throw new GameError('В голосовом канале нет мест');
    const peers = [...set];
    set.add(id);
    this.where.set(id, code);
    for (const p of peers) this.emit(p, 'voice:peer', { id, joined: true });
    return peers;
  }

  leave(id) {
    const code = this.where.get(id);
    if (!code) return;
    this.where.delete(id);
    const set = this.rooms.get(code);
    if (!set) return;
    set.delete(id);
    for (const p of set) this.emit(p, 'voice:peer', { id, joined: false });
    if (!set.size) this.rooms.delete(code);
  }

  /** Переслать сигнал: только внутри одной комнаты */
  signal(from, to, data) {
    const code = this.where.get(from);
    if (!code || this.where.get(to) !== code) throw new GameError('Этого кота нет в голосовом канале');
    if (!data || typeof data !== 'object') throw new GameError('Пустой сигнал');
    const size = JSON.stringify(data).length;
    if (size > 20000) throw new GameError('Слишком большой сигнал');
    this.emit(to, 'voice:signal', { from, data });
  }

  /** Комната закрылась */
  closeRoom(code) {
    const set = this.rooms.get(code);
    if (!set) return;
    for (const id of set) this.where.delete(id);
    this.rooms.delete(code);
  }

  members(code) { return [...(this.rooms.get(code) ?? [])]; }
}
