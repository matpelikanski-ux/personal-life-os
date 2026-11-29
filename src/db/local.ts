import Dexie, { type Table } from 'dexie';
import type { Day, Goal, Habit, HabitLog, Profile, TableName, Task } from '../domain/schema';

/** Wpis kolejki zmian do wysłania. Przechowujemy tylko odnośnik — wysyłana jest aktualna wersja rekordu. */
export interface OutboxEntry {
  table: TableName;
  id: string;
  queued_at: string;
}

export interface MetaEntry {
  key: string;
  value: string | number | null;
}

export class LifeOsDB extends Dexie {
  profiles!: Table<Profile, string>;
  goals!: Table<Goal, string>;
  tasks!: Table<Task, string>;
  habits!: Table<Habit, string>;
  habit_logs!: Table<HabitLog, string>;
  days!: Table<Day, string>;
  outbox!: Table<OutboxEntry, [TableName, string]>;
  meta!: Table<MetaEntry, string>;

  constructor(name = 'lifeos') {
    super(name);
    this.version(1).stores({
      profiles: 'id',
      goals: 'id, quarter, status',
      tasks: 'id, planned_for, due_date, status, area',
      habits: 'id, sort_order',
      habit_logs: 'id, date, habit_id',
      days: 'id',
      outbox: '[table+id], queued_at',
      meta: 'key',
    });
  }
}

let current: LifeOsDB | null = null;
export function getDb(): LifeOsDB {
  current ??= new LifeOsDB();
  return current;
}
