import { isoWeekday, localDate, shiftDate } from './dates';
import { dailyScore, isHabitDue } from './daily';
import type { Day, Habit, HabitLog, Task } from './schema';
import { createdDateFromId } from './plan';

/** Nawyk liczy się dopiero od dnia utworzenia (data z UUID v7). */
export const habitExistsOn = (h: Habit, date: string): boolean => (createdDateFromId(h.id, (d) => localDate(d)) ?? '0000-00-00') <= date;

export const weekStart = (date: string): string => shiftDate(date, -(isoWeekday(date) - 1));
export const weekDates = (monday: string): string[] => Array.from({ length: 7 }, (_, i) => shiftDate(monday, i));

/** Kwartał w formacie bazy: 2026-Q4. */
export const quarterOf = (date: string): string => `${date.slice(0, 4)}-Q${Math.floor((Number(date.slice(5, 7)) - 1) / 3) + 1}`;

/** Numer tygodnia ISO 8601 (do nagłówka). */
export function isoWeekNumber(date: string): number {
  const thursday = shiftDate(date, 4 - isoWeekday(date));
  const jan1 = `${thursday.slice(0, 4)}-01-01`;
  const [y, m, d] = thursday.split('-').map(Number) as [number, number, number];
  const days = (Date.UTC(y, m - 1, d) - Date.UTC(Number(jan1.slice(0, 4)), 0, 1)) / 86400000;
  return Math.floor(days / 7) + 1;
}

export interface History {
  days: Day[];
  tasks: Task[];
  habits: Habit[];
  logs: HabitLog[];
}

/** Wynik dnia: zapisany przy zamknięciu dnia, w przeciwnym razie liczony z bieżących danych. */
export function scoreFor(date: string, h: History): number | null {
  const day = h.days.find((d) => d.date === date && d.deleted_at === null);
  if (day?.closed_at && day.score !== null) return day.score;
  if (!day && !h.logs.some((l) => l.date === date)) return null;
  const mode = day?.mode ?? 'normal';
  return dailyScore({
    day: { mode, priorities: day?.priorities ?? [], one_percent: day?.one_percent ?? null, one_percent_done: day?.one_percent_done ?? false },
    priorityTasks: h.tasks,
    habits: h.habits.filter((x) => isHabitDue(x, date) && habitExistsOn(x, date)),
    logs: h.logs.filter((l) => l.date === date && l.deleted_at === null),
  }).score;
}

export interface WeekSummary {
  scores: { date: string; score: number | null; mode: Day['mode'] | null }[];
  avgScore: number | null;
  closedDays: number;
  habitsDone: number;
  habitsDue: number;
  prioritiesDone: number;
  prioritiesTotal: number;
  onePercentDone: number;
  tasksDone: number;
}

export function weekSummary(monday: string, today: string, h: History): WeekSummary {
  const dates = weekDates(monday).filter((d) => d <= today);
  const live = (d: Day | undefined) => (d && d.deleted_at === null ? d : undefined);
  const dayOf = (date: string) => live(h.days.find((d) => d.date === date));
  const scores = weekDates(monday).map((date) => ({ date, score: date <= today ? scoreFor(date, h) : null, mode: dayOf(date)?.mode ?? null }));
  const valid = scores.map((s) => s.score).filter((s): s is number => s !== null);

  let habitsDone = 0;
  let habitsDue = 0;
  let prioritiesDone = 0;
  let prioritiesTotal = 0;
  let onePercentDone = 0;
  for (const date of dates) {
    const day = dayOf(date);
    if (day?.mode === 'recovery') continue;
    for (const habit of h.habits.filter((x) => isHabitDue(x, date) && habitExistsOn(x, date))) {
      const s = h.logs.find((l) => l.habit_id === habit.id && l.date === date && l.deleted_at === null)?.status;
      if (s === 'rest') continue;
      habitsDue++;
      if (s === 'full' || s === 'minimal') habitsDone++;
    }
    for (const id of day?.priorities ?? []) {
      const t = h.tasks.find((x) => x.id === id && x.deleted_at === null);
      if (!t) continue;
      prioritiesTotal++;
      if (t.status === 'done') prioritiesDone++;
    }
    if (day?.one_percent_done) onePercentDone++;
  }
  const end = shiftDate(monday, 7);
  const tasksDone = h.tasks.filter((t) => t.deleted_at === null && t.status === 'done' && t.done_at && localDate(new Date(t.done_at)) >= monday && localDate(new Date(t.done_at)) < end).length;

  return {
    scores,
    avgScore: valid.length ? Math.round(valid.reduce((a, b) => a + b, 0) / valid.length) : null,
    closedDays: dates.filter((d) => dayOf(d)?.closed_at).length,
    habitsDone,
    habitsDue,
    prioritiesDone,
    prioritiesTotal,
    onePercentDone,
    tasksDone,
  };
}

export const IMPROVEMENT_PROJECT = 'Usprawnienie tygodnia';
