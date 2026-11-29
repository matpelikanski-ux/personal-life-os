import { z } from 'zod';
import type { LifeOsDB } from '../db/local';
import { SCHEMAS, TABLES, type AnyRow, type TableName } from '../domain/schema';
import { clock } from './clock';

export const BACKUP_FORMAT = 'lifeos-backup';
export const BACKUP_VERSION = 1;

const envelope = z.object({
  format: z.literal(BACKUP_FORMAT),
  schemaVersion: z.literal(BACKUP_VERSION),
  exportedAt: z.string(),
  tables: z.record(z.string(), z.array(z.unknown())),
});

export type Backup = z.infer<typeof envelope>;

/** Pełny eksport wszystkich danych (łącznie z usuniętymi, by odtworzenie było wierne). */
export async function exportAll(db: LifeOsDB): Promise<Backup> {
  const tables: Record<string, unknown[]> = {};
  for (const t of TABLES) tables[t] = await db.table(t).toArray();
  return { format: BACKUP_FORMAT, schemaVersion: BACKUP_VERSION, exportedAt: clock.now().toISOString(), tables };
}

export interface ImportReport {
  added: number;
  updated: number;
  skipped: number; // lokalna wersja nowsza lub identyczna
  invalid: { table: string; index: number; reason: string }[];
}

export const MAX_BACKUP_BYTES = 20 * 1024 * 1024;

/**
 * Odtworzenie z kopii: każdy rekord walidowany, nowsza wersja wygrywa, nic nie jest kasowane.
 * Zaimportowane zmiany trafiają do kolejki, więc zsynchronizują się z serwerem.
 */
export async function importBackup(db: LifeOsDB, text: string): Promise<ImportReport> {
  if (text.length > MAX_BACKUP_BYTES) throw new Error('Plik kopii jest za duży (maks. 20 MB).');
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch {
    throw new Error('To nie jest poprawny plik JSON.');
  }
  const env = envelope.safeParse(json);
  if (!env.success) throw new Error('To nie jest kopia Life OS lub ma nieobsługiwaną wersję.');

  const report: ImportReport = { added: 0, updated: 0, skipped: 0, invalid: [] };
  const valid: [TableName, AnyRow][] = [];
  for (const [table, rows] of Object.entries(env.data.tables)) {
    if (!(TABLES as string[]).includes(table)) {
      report.invalid.push({ table, index: -1, reason: 'Nieznana tabela' });
      continue;
    }
    rows.forEach((raw, index) => {
      const r = SCHEMAS[table as TableName].safeParse(raw);
      if (r.success) valid.push([table as TableName, r.data as AnyRow]);
      else report.invalid.push({ table, index, reason: r.error.issues[0]?.message ?? 'Błąd walidacji' });
    });
  }

  await db.transaction('rw', [...TABLES.map((t) => db.table(t)), db.outbox], async () => {
    for (const [table, row] of valid) {
      const local = (await db.table(table).get(row.id)) as AnyRow | undefined;
      if (local && local.updated_at >= row.updated_at) {
        report.skipped++;
        continue;
      }
      await db.table(table).put(row);
      await db.outbox.put({ table, id: row.id, queued_at: clock.now().toISOString() });
      if (local) report.updated++;
      else report.added++;
    }
  });
  return report;
}
