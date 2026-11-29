import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type { AnyRow, TableName } from '../domain/schema';
import type { Remote, RemoteRow } from './remote';

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;

/** Klient Supabase albo null, gdy aplikacja działa w trybie tylko lokalnym (brak konfiguracji). */
export const supabase: SupabaseClient | null =
  url && anonKey ? createClient(url, anonKey, { auth: { persistSession: true, autoRefreshToken: true } }) : null;

export class SupabaseRemote implements Remote {
  private readonly client: SupabaseClient;
  constructor(client: SupabaseClient) {
    this.client = client;
  }

  async push(table: TableName, rows: AnyRow[]): Promise<void> {
    const { error } = await this.client.from(table).upsert(rows, { onConflict: 'user_id,id' });
    if (error) throw new Error(`Synchronizacja (${table}): ${error.message}`);
  }

  async pull(table: TableName, afterSeq: number, limit: number): Promise<RemoteRow[]> {
    const { data, error } = await this.client
      .from(table)
      .select('*')
      .gt('server_seq', afterSeq)
      .order('server_seq', { ascending: true })
      .limit(limit);
    if (error) throw new Error(`Synchronizacja (${table}): ${error.message}`);
    return (data ?? []).map(({ user_id: _u, ...row }) => row as RemoteRow);
  }
}
