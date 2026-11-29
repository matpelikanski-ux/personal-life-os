import type { AnyRow, TableName } from '../domain/schema';

export type RemoteRow = Record<string, unknown> & { id: string; updated_at: string; server_seq: number };

/** Abstrakcja serwera — implementacja Supabase w produkcji, atrapa w pamięci w testach. */
export interface Remote {
  push(table: TableName, rows: AnyRow[]): Promise<void>;
  pull(table: TableName, afterSeq: number, limit: number): Promise<RemoteRow[]>;
}

/**
 * Atrapa serwera odwzorowująca regułę triggera lifeos_sync_guard:
 * starsza wersja (updated_at) nie nadpisuje nowszej, każda przyjęta zmiana dostaje nowy server_seq.
 */
export class MemoryRemote implements Remote {
  private seq = 0;
  readonly data = new Map<string, RemoteRow>();
  failNext = false;

  async push(table: TableName, rows: AnyRow[]): Promise<void> {
    if (this.failNext) {
      this.failNext = false;
      throw new Error('Brak połączenia (symulacja)');
    }
    for (const row of rows) {
      const key = `${table}/${row.id}`;
      const existing = this.data.get(key);
      if (existing && row.updated_at < existing.updated_at) continue;
      this.data.set(key, { ...structuredClone(row), server_seq: ++this.seq, __table: table });
    }
  }

  async pull(table: TableName, afterSeq: number, limit: number): Promise<RemoteRow[]> {
    return [...this.data.values()]
      .filter((r) => r.__table === table && r.server_seq > afterSeq)
      .sort((a, b) => a.server_seq - b.server_seq)
      .slice(0, limit)
      .map(({ __table: _t, ...rest }) => structuredClone(rest) as RemoteRow);
  }
}
