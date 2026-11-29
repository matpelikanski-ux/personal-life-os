import type { LifeOsDB } from './local';
import { SCHEMAS, type RowTypes, type TableName } from '../domain/schema';
import { nextUpdatedAt, clock } from '../lib/clock';

export class ValidationError extends Error {
  readonly issues: string[];
  constructor(issues: string[]) {
    super(issues.join('; '));
    this.issues = issues;
    this.name = 'ValidationError';
  }
}

export function validate<T extends TableName>(table: T, row: unknown): RowTypes[T] {
  const res = SCHEMAS[table].safeParse(row);
  if (!res.success) {
    throw new ValidationError(res.error.issues.map((i) => `${i.path.join('.') || 'rekord'}: ${i.message}`));
  }
  return res.data as RowTypes[T];
}

type Draft<T extends TableName> = Omit<RowTypes[T], 'updated_at' | 'deleted_at'> & { deleted_at?: string | null };

/**
 * Zapis lokalny: walidacja, nowy znacznik czasu, rekord + wpis kolejki w jednej transakcji.
 * Interfejs nigdy nie czeka na sieć — synchronizacja wyśle zmianę później.
 */
export async function save<T extends TableName>(db: LifeOsDB, table: T, draft: Draft<T>): Promise<RowTypes[T]> {
  return db.transaction('rw', [db.table(table), db.outbox], async () => {
    const prev = (await db.table(table).get(draft.id)) as RowTypes[T] | undefined;
    const row = validate(table, {
      ...draft,
      deleted_at: draft.deleted_at ?? null,
      updated_at: nextUpdatedAt(prev?.updated_at),
    });
    await db.table(table).put(row);
    await db.outbox.put({ table, id: row.id, queued_at: clock.now().toISOString() });
    return row;
  });
}

/** Miękkie usunięcie: rekord dostaje deleted_at i synchronizuje się jak zwykła zmiana. */
export async function softDelete(db: LifeOsDB, table: TableName, id: string): Promise<void> {
  await db.transaction('rw', [db.table(table), db.outbox], async () => {
    const prev = await db.table(table).get(id);
    if (!prev) return;
    const now = clock.now().toISOString();
    await db.table(table).put({ ...prev, deleted_at: now, updated_at: nextUpdatedAt(prev.updated_at) });
    await db.outbox.put({ table, id, queued_at: now });
  });
}
