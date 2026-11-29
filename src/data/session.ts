import { useEffect, useState } from 'react';
import type { Session } from '@supabase/supabase-js';
import { getDb } from '../db/local';
import { TABLES } from '../domain/schema';
import { supabase } from '../sync/supabase';

export function useSession(): Session | null | undefined {
  const [session, setSession] = useState<Session | null | undefined>(supabase ? undefined : null);
  useEffect(() => {
    if (!supabase) return;
    void supabase.auth.getSession().then(({ data }) => setSession(data.session));
    const { data } = supabase.auth.onAuthStateChange((_e, s) => setSession(s));
    return () => data.subscription.unsubscribe();
  }, []);
  return session;
}

/** Wylogowanie czyści dane z tego urządzenia (ochrona na urządzeniu współdzielonym). */
export async function signOutAndWipe(): Promise<void> {
  await supabase?.auth.signOut();
  const db = getDb();
  await db.transaction('rw', [...TABLES.map((t) => db.table(t)), db.outbox, db.meta], async () => {
    for (const t of TABLES) await db.table(t).clear();
    await db.outbox.clear();
    await db.meta.clear();
  });
}
