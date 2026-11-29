import { getDb } from '../db/local';
import { resetCursors, syncOnce } from './engine';
import { supabase, SupabaseRemote } from './supabase';

export type SyncState =
  | { kind: 'local-only' } // brak konfiguracji serwera
  | { kind: 'signed-out' }
  | { kind: 'offline' }
  | { kind: 'syncing' }
  | { kind: 'ok'; at: string }
  | { kind: 'error'; message: string };

type Listener = (s: SyncState) => void;
let state: SyncState = supabase ? { kind: 'signed-out' } : { kind: 'local-only' };
const listeners = new Set<Listener>();
const set = (s: SyncState) => {
  state = s;
  listeners.forEach((l) => l(s));
};

export const getSyncState = () => state;
export function subscribeSync(l: Listener): () => void {
  listeners.add(l);
  return () => listeners.delete(l);
}

let running: Promise<void> | null = null;
let signedIn = false;
const lastUserKey = 'meta:user';

/** Jedna synchronizacja naraz; wywołania w trakcie dołączają do bieżącej. */
export function requestSync(): Promise<void> {
  if (!supabase || !signedIn) return Promise.resolve();
  if (!navigator.onLine) {
    set({ kind: 'offline' });
    return Promise.resolve();
  }
  running ??= (async () => {
    set({ kind: 'syncing' });
    try {
      await syncOnce(getDb(), new SupabaseRemote(supabase));
      set({ kind: 'ok', at: new Date().toISOString() });
    } catch (e) {
      set({ kind: 'error', message: e instanceof Error ? e.message : String(e) });
    } finally {
      running = null;
    }
  })();
  return running;
}

let timer: ReturnType<typeof setTimeout> | null = null;
/** Synchronizacja chwilę po lokalnej zmianie (grupuje szybkie edycje). */
export function scheduleSync(delayMs = 1500): void {
  if (timer) clearTimeout(timer);
  timer = setTimeout(() => void requestSync(), delayMs);
}

export function startSyncService(): void {
  if (!supabase) return;
  supabase.auth.onAuthStateChange(async (_event, session) => {
    signedIn = Boolean(session);
    if (!session) {
      set({ kind: 'signed-out' });
      return;
    }
    // Inne konto niż poprzednio na tym urządzeniu: pobierz wszystko od nowa
    const db = getDb();
    const prev = (await db.meta.get(lastUserKey))?.value;
    if (prev && prev !== session.user.id) await resetCursors(db);
    await db.meta.put({ key: lastUserKey, value: session.user.id });
    void requestSync();
  });
  window.addEventListener('online', () => void requestSync());
  window.addEventListener('offline', () => set({ kind: 'offline' }));
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') void requestSync();
  });
  setInterval(() => void requestSync(), 5 * 60_000);
}
