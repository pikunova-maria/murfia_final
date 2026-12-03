// Сохранённый профиль (токен в localStorage) и вход на сервер. Благодаря токену игрок
// возвращается в свою комнату после обновления страницы или обрыва связи.
import { api } from './api';
import { useGameStore } from '../store/gameStore';

const KEY = 'murfia.session';
export interface Session { token: string; name: string; avatar: string }

export function loadSession(): Session | null {
  try {
    const raw = localStorage.getItem(KEY);
    return raw ? (JSON.parse(raw) as Session) : null;
  } catch {
    return null;
  }
}

const ACCOUNTS = 'murfia.accounts';

/** Все коты, которыми играли на этом устройстве (чтобы после «Сменить кота» можно было вернуться) */
export function listAccounts(): Session[] {
  try {
    const raw = localStorage.getItem(ACCOUNTS);
    const list = raw ? (JSON.parse(raw) as Session[]) : [];
    return Array.isArray(list) ? list.filter((a) => a && typeof a.token === 'string') : [];
  } catch {
    return [];
  }
}

function saveAccounts(list: Session[]) {
  try { localStorage.setItem(ACCOUNTS, JSON.stringify(list.slice(0, 12))); } catch { /* приватный режим */ }
}

/** Убрать кота из списка этого устройства (на сервере профиль остаётся — вернуться можно по коду) */
export function forgetAccount(token: string) {
  saveAccounts(listAccounts().filter((a) => a.token !== token));
}

function saveSession(s: Session) {
  try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { /* приватный режим */ }
  saveAccounts([s, ...listAccounts().filter((a) => a.token !== s.token)]);
}

export function clearSession() {
  try { localStorage.removeItem(KEY); } catch { /* ignore */ }
}

/** Войти (или зарегистрироваться) и применить результат к стору */
export async function performLogin(input: { token?: string; name: string; avatar: string; restore?: boolean }) {
  const r = await api.login(input);
  if (r.profile.token) saveSession({ token: r.profile.token, name: r.profile.name, avatar: r.profile.avatar });
  const st = useGameStore.getState();
  st.setProfile(r.profile);
  if (!r.roomCode) st.leaveAll(); // комната закрылась, пока нас не было
  if (r.dailyBonus > 0) st.setDailyBonus(r.dailyBonus);
  return r;
}

/** Выйти из профиля. Кот остаётся в списке «Мои коты» этого устройства, вернуться можно в один клик или по коду */
export function logout() {
  clearSession();
  const st = useGameStore.getState();
  st.leaveAll();
  st.setProfile(null);
  st.setMenuScreen('home');
}

/** Обновить имя/аватар в сохранённой сессии (токен остаётся) */
export function saveProfileLocal(name: string, avatar: string) {
  const s = loadSession();
  if (s) saveSession({ ...s, name, avatar });
}
