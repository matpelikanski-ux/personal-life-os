import { getDb } from '../db/local';
import { save, softDelete } from '../db/repo';
import { emptyDay, type HabitStatus } from '../domain/daily';
import { habitLogId, uuidv7 } from '../domain/ids';
import type { Area, Day, Habit } from '../domain/schema';
import { clock } from '../lib/clock';
import { scheduleSync } from '../sync/service';

type DayPatch = Partial<Omit<Day, 'id' | 'date' | 'updated_at' | 'deleted_at'>>;

/** Zmienia dzień; rekord dnia powstaje przy pierwszej zmianie (id = data, więc bez duplikatów między urządzeniami). */
export async function updateDay(date: string, patch: DayPatch): Promise<Day> {
  const db = getDb();
  const prev = await db.days.get(date);
  const current = prev && prev.deleted_at === null ? prev : { ...emptyDay(date) };
  const row = await save(db, 'days', { ...current, ...patch, id: date, date });
  scheduleSync();
  return row;
}

export const MAX_PRIORITIES = 3;

/** Dodaje lub usuwa zadanie z priorytetów dnia (maks. 3). Zwraca false, gdy limit jest już osiągnięty. */
export async function togglePriority(date: string, taskId: string): Promise<boolean> {
  const day = await getDb().days.get(date);
  const list = day && day.deleted_at === null ? day.priorities : [];
  if (list.includes(taskId)) {
    await updateDay(date, { priorities: list.filter((id) => id !== taskId) });
    return true;
  }
  if (list.length >= MAX_PRIORITIES) return false;
  await updateDay(date, { priorities: [...list, taskId] });
  return true;
}

/** Ustawia status nawyku na dany dzień; ponowne kliknięcie tego samego statusu (null) usuwa wpis. */
export async function setHabitStatus(habitId: string, date: string, status: HabitStatus | null): Promise<void> {
  const db = getDb();
  const id = habitLogId(habitId, date);
  if (status === null) await softDelete(db, 'habit_logs', id);
  else await save(db, 'habit_logs', { id, habit_id: habitId, date, status });
  scheduleSync();
}

export interface NewHabit {
  name: string;
  area: Area;
  full_version: string | null;
  min_version: string | null;
  days_mask: number;
}

export async function addHabit(input: NewHabit): Promise<Habit> {
  const db = getDb();
  const count = await db.habits.filter((h) => h.deleted_at === null).count();
  const row = await save(db, 'habits', { id: uuidv7(), goal_id: null, sort_order: count, shugyo_start: null, ...input });
  scheduleSync();
  return row;
}

export async function updateHabit(habit: Habit, patch: Partial<NewHabit> & { sort_order?: number; shugyo_start?: string | null }): Promise<void> {
  await save(getDb(), 'habits', { ...habit, shugyo_start: habit.shugyo_start ?? null, ...patch });
  scheduleSync();
}

/**
 * Start testu Shugyō od dziś. Próg zaliczenia (wersja minimum) jest wymagany z góry, żeby w gorszy dzień nie negocjować.
 * Zwraca false, gdy inny nawyk ma już aktywne Shugyō albo brakuje progu.
 */
export async function startShugyo(habit: Habit, threshold: string, today: string): Promise<boolean> {
  const min = threshold.trim();
  if (!min) return false;
  const others = await getDb().habits.filter((h) => h.deleted_at === null && Boolean(h.shugyo_start) && h.id !== habit.id).count();
  if (others > 0) return false;
  await updateHabit(habit, { min_version: min, shugyo_start: today });
  return true;
}

export async function endShugyo(habit: Habit): Promise<void> {
  await updateHabit(habit, { shugyo_start: null });
}

export async function deleteHabit(id: string): Promise<void> {
  await softDelete(getDb(), 'habits', id);
  scheduleSync();
}

/** Zamknięcie dnia: zapisuje refleksję, energię, wynik i znacznik zamknięcia. */
export async function closeDay(date: string, input: { energy: number | null; good: string; change: string; score: number | null }) {
  await updateDay(date, {
    energy: input.energy,
    reflection_good: input.good.trim() || null,
    reflection_change: input.change.trim() || null,
    score: input.score,
    closed_at: clock.now().toISOString(),
  });
}

export async function reopenDay(date: string) {
  await updateDay(date, { closed_at: null });
}
