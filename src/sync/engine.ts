import type { LifeOsDB } from '../db/local';
import { SCHEMAS, TABLES, type AnyRow, type TableName } from '../domain/schema';
import type { Remote } from './remote';

const PUSH_CHUNK = 200;
const PULL_PAGE = 500;
const cursorKey = (t: TableName) => `cursor:${t}`;

export interface SyncResult {
  pushed: number;
  pulled: number;
  rejected: number; // rekordy z serwera odrzucone przez walidację
}

/** Wysyła zmiany z kolejki. Wpis znika z kolejki tylko, gdy rekord nie zmienił się w trakcie wysyłki. */
async function push(db: LifeOsDB, remote: Remote): Promise<number> {
  let pushed = 0;
  for (const table of TABLES) {
    const entries = await db.outbox.where('[table+id]').between([table, ''], [table, '￿']).toArray();
    for (let i = 0; i < entries.length; i += PUSH_CHUNK) {
      const chunk = entries.slice(i, i + PUSH_CHUNK);
      const rows = (await db.table(table).bulkGet(chunk.map((e) => e.id))).filter(Boolean) as AnyRow[];
      if (rows.length) await remote.push(table, rows);
      await db.transaction('rw', [db.table(table), db.outbox], async () => {
        for (const sent of rows) {
          const now = (await db.table(table).get(sent.id)) as AnyRow | undefined;
          if (now && now.updated_at === sent.updated_at) await db.outbox.delete([table, sent.id]);
        }
        // wpisy wskazujące na nieistniejące rekordy nie mają czego wysłać
        for (const e of chunk) if (!rows.some((r) => r.id === e.id)) await db.outbox.delete([table, e.id]);
      });
      pushed += rows.length;
    }
  }
  return pushed;
}

/** Pobiera zmiany od kursora; nowsza wersja (updated_at) wygrywa, lokalna nowsza zmiana pozostaje w kolejce. */
async function pull(db: LifeOsDB, remote: Remote): Promise<{ pulled: number; rejected: number }> {
  let pulled = 0;
  let rejected = 0;
  for (const table of TABLES) {
    let cursor = Number((await db.meta.get(cursorKey(table)))?.value ?? 0);
    for (;;) {
      const page = await remote.pull(table, cursor, PULL_PAGE);
      if (!page.length) break;
      await db.transaction('rw', [db.table(table), db.outbox, db.meta], async () => {
        for (const raw of page) {
          const parsed = SCHEMAS[table].safeParse(raw);
          if (!parsed.success) {
            rejected++;
            continue;
          }
          const incoming = parsed.data as AnyRow;
          const local = (await db.table(table).get(incoming.id)) as AnyRow | undefined;
          if (!local || incoming.updated_at >= local.updated_at) {
            await db.table(table).put(incoming);
            await db.outbox.delete([table, incoming.id]); // serwer ma wersję co najmniej tak nową
            pulled++;
          }
        }
        cursor = page[page.length - 1]!.server_seq;
        await db.meta.put({ key: cursorKey(table), value: cursor });
      });
      if (page.length < PULL_PAGE) break;
    }
  }
  return { pulled, rejected };
}

export async function syncOnce(db: LifeOsDB, remote: Remote): Promise<SyncResult> {
  const pushed = await push(db, remote);
  const { pulled, rejected } = await pull(db, remote);
  return { pushed, pulled, rejected };
}

/** Pełna ponowna synchronizacja (np. po zmianie konta lub podejrzeniu rozjazdu). */
export async function resetCursors(db: LifeOsDB): Promise<void> {
  await db.meta.bulkDelete(TABLES.map(cursorKey));
}
