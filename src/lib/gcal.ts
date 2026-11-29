import { dayStartIso, eventBody, eventsForDay, type ApiEvent, type CalEvent } from '../domain/calendar';
import { shiftDate } from '../domain/dates';

/**
 * Kalendarz Google bez serwera: Google Identity Services (model tokena) w przeglądarce + Calendar API v3.
 * Token dostępu jest krótkotrwały (bez tokenu odświeżania), trzymany tylko w pamięci karty.
 * Client ID jest publiczny i zapisany lokalnie na urządzeniu. Wydarzenia dnia są buforowane lokalnie.
 * Dokumentacja: https://developers.google.com/identity/oauth2/web/guides/use-token-model
 */

export const GCAL_SCOPE = 'https://www.googleapis.com/auth/calendar.events';
const GIS_SRC = 'https://accounts.google.com/gsi/client';
const API = 'https://www.googleapis.com/calendar/v3/calendars/primary/events';
const KEY_CLIENT = 'lifeos.gcal.clientId';
const KEY_EVENTS = 'lifeos.gcal.events';

interface TokenResponse {
  access_token?: string;
  expires_in?: number;
  error?: string;
  error_description?: string;
}
interface TokenClient {
  requestAccessToken: (o?: { prompt?: string }) => void;
}
declare global {
  interface Window {
    google?: { accounts: { oauth2: { initTokenClient: (c: { client_id: string; scope: string; callback: (r: TokenResponse) => void; error_callback?: (e: { type: string }) => void }) => TokenClient } } };
  }
}

const safe = <T>(fn: () => T, fallback: T): T => {
  try {
    return fn();
  } catch {
    return fallback;
  }
};

export const getClientId = (): string => safe(() => localStorage.getItem(KEY_CLIENT) ?? '', '');
export function setClientId(id: string) {
  safe(() => (id ? localStorage.setItem(KEY_CLIENT, id.trim()) : localStorage.removeItem(KEY_CLIENT)), undefined);
  token = null;
}
export const isValidClientId = (id: string) => /^[\w-]+\.apps\.googleusercontent\.com$/.test(id.trim());

export interface CachedDay {
  date: string;
  fetchedAt: string;
  events: CalEvent[];
}
export function cachedEvents(date: string): CachedDay | null {
  const all = safe(() => JSON.parse(localStorage.getItem(KEY_EVENTS) ?? '{}') as Record<string, CachedDay>, {});
  return all[date] ?? null;
}
function cache(day: CachedDay) {
  safe(() => {
    const all = JSON.parse(localStorage.getItem(KEY_EVENTS) ?? '{}') as Record<string, CachedDay>;
    all[day.date] = day;
    // trzymamy tylko ostatnie dni
    const keep = Object.fromEntries(Object.entries(all).filter(([d]) => d >= shiftDate(day.date, -7)));
    localStorage.setItem(KEY_EVENTS, JSON.stringify(keep));
  }, undefined);
}
export function forgetCalendar() {
  safe(() => {
    localStorage.removeItem(KEY_EVENTS);
    localStorage.removeItem(KEY_CLIENT);
  }, undefined);
  token = null;
}

let token: { value: string; expires: number } | null = null;
let gisLoading: Promise<void> | null = null;

function loadGis(): Promise<void> {
  if (window.google?.accounts?.oauth2) return Promise.resolve();
  gisLoading ??= new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = GIS_SRC;
    s.async = true;
    s.onload = () => resolve();
    s.onerror = () => {
      gisLoading = null;
      reject(new Error('Nie udało się wczytać logowania Google. Sprawdź internet.'));
    };
    document.head.append(s);
  });
  return gisLoading;
}

export const hasToken = () => !!token && token.expires > Date.now() + 60_000;

/** Prosi o token (okienko Google). Musi być wywołane z kliknięcia użytkownika. */
async function getToken(): Promise<string> {
  if (hasToken()) return token!.value;
  const clientId = getClientId();
  if (!clientId) throw new Error('Najpierw wpisz Client ID w Ustawieniach.');
  await loadGis();
  return new Promise((resolve, reject) => {
    const client = window.google!.accounts.oauth2.initTokenClient({
      client_id: clientId,
      scope: GCAL_SCOPE,
      callback: (r) => {
        if (!r.access_token) return reject(new Error(r.error_description || 'Google nie przyznał dostępu do kalendarza.'));
        token = { value: r.access_token, expires: Date.now() + (r.expires_in ?? 3600) * 1000 };
        resolve(r.access_token);
      },
      error_callback: (e) => reject(new Error(e.type === 'popup_closed' ? 'Okno Google zostało zamknięte.' : 'Nie udało się połączyć z Google.')),
    });
    client.requestAccessToken({ prompt: '' });
  });
}

async function api(url: string, init: RequestInit = {}): Promise<Response> {
  const t = await getToken();
  const res = await fetch(url, { ...init, headers: { ...init.headers, Authorization: `Bearer ${t}`, 'Content-Type': 'application/json' } });
  if (res.status === 401) token = null;
  if (!res.ok) throw new Error(res.status === 401 ? 'Dostęp wygasł. Kliknij jeszcze raz.' : `Kalendarz Google zwrócił błąd ${res.status}.`);
  return res;
}

/** Pobiera wydarzenia z kalendarza głównego na dany dzień i zapisuje je lokalnie. */
export async function refreshDay(date: string): Promise<CachedDay> {
  const q = new URLSearchParams({ timeMin: dayStartIso(date), timeMax: dayStartIso(shiftDate(date, 1)), singleEvents: 'true', orderBy: 'startTime', maxResults: '100' });
  const res = await api(`${API}?${q}`);
  const body = (await res.json()) as { items?: ApiEvent[] };
  const day = { date, fetchedAt: new Date().toISOString(), events: eventsForDay(body.items ?? [], date) };
  cache(day);
  return day;
}

/** Dodaje zadanie jako wydarzenie do kalendarza głównego. */
export async function addEvent(title: string, date: string, time: string, minutes: number): Promise<void> {
  await api(API, { method: 'POST', body: JSON.stringify(eventBody(title, date, time, minutes)) });
}
