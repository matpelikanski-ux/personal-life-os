import { isoWeekday, shiftDate } from './dates';
import { isHabitDue, type HabitStatus } from './daily';
import type { Habit, Profile, Task } from './schema';
import { busyMinutes, type CalEvent } from './calendar';

export const DEFAULT_PROFILE: Omit<Profile, 'updated_at' | 'deleted_at'> = {
  id: 'profile',
  work_start: null,
  work_end: null,
  sleep_start: null,
  sleep_end: null,
  buffer_pct: 20,
  morning_time: null,
  evening_time: null,
  weekly_review_dow: 7,
};

export const minutesOf = (hhmm: string): number => {
  const [h, m] = hhmm.split(':').map(Number) as [number, number];
  return h * 60 + m;
};

/** Długość przedziału od `from` do `to`; przedział przez północ (np. 22:00–06:00) jest obsługiwany. */
export const span = (from: string, to: string): number => {
  const d = minutesOf(to) - minutesOf(from);
  return d > 0 ? d : d + 1440;
};

/** Dni pracy: poniedziałek–piątek. */
export const isWorkday = (date: string): boolean => isoWeekday(date) <= 5;

export interface Bucket {
  planned: number;
  /** Dostępne minuty po odjęciu bufora; null, gdy brak godzin w profilu. */
  capacity: number | null;
}

export interface PlanCheck {
  work: Bucket | null;
  free: Bucket;
  /** Minuty zajęte przez wydarzenia z kalendarza (w pracy i poza nią). */
  busy: { work: number; free: number };
  overloaded: boolean;
}

/**
 * Kontrola realności planu: zadania z obszaru „Praca” porównujemy z godzinami pracy,
 * pozostałe z czasem wolnym (czas czuwania minus praca). Wydarzenia z kalendarza zmniejszają dostępny czas
 * w oknie, w którym się odbywają. Z obu odejmujemy bufor z profilu.
 */
export function planCheck(
  profile: Pick<Profile, 'work_start' | 'work_end' | 'sleep_start' | 'sleep_end' | 'buffer_pct'>,
  tasks: Pick<Task, 'area' | 'estimate_min' | 'status'>[],
  date: string,
  events: readonly CalEvent[] = [],
): PlanCheck {
  const open = tasks.filter((t) => t.status === 'open');
  const sum = (list: typeof open) => list.reduce((s, t) => s + (t.estimate_min ?? 0), 0);
  const keep = 1 - profile.buffer_pct / 100;
  const workSpan = isWorkday(date) && profile.work_start && profile.work_end ? span(profile.work_start, profile.work_end) : 0;
  const awake = profile.sleep_start && profile.sleep_end ? span(profile.sleep_end, profile.sleep_start) : null;

  const busyWork = workSpan ? busyMinutes(events, profile.work_start!, profile.work_end!) : 0;
  const busyAwake = awake === null ? 0 : busyMinutes(events, profile.sleep_end!, profile.sleep_start!);
  const busyFree = Math.max(0, busyAwake - busyWork);

  const workTasks = open.filter((t) => t.area === 'praca');
  const otherTasks = open.filter((t) => t.area !== 'praca');
  const work: Bucket | null = workSpan ? { planned: sum(workTasks), capacity: Math.max(0, Math.floor((workSpan - busyWork) * keep)) } : null;
  // Bez godzin pracy zadania „Praca” liczą się do czasu wolnego.
  const freePlanned = work ? sum(otherTasks) : sum(open);
  const free: Bucket = { planned: freePlanned, capacity: awake === null ? null : Math.max(0, Math.floor((awake - workSpan - busyFree) * keep)) };
  const over = (b: Bucket | null) => !!b && b.capacity !== null && b.planned > b.capacity;
  return { work, free, busy: { work: busyWork, free: busyFree }, overloaded: over(work) || over(free) };
}

export type Warning =
  | { kind: 'overload'; text: string }
  | { kind: 'postponed'; text: string; taskId: string }
  | { kind: 'habit-skipped'; text: string; habitId: string };

/** Nawyk pominięty: ostatnie 3 zaplanowane dni (przed dziś) bez wykonania; odpoczynek i regeneracja się nie liczą. */
export function habitMissedThree(habit: Habit, logs: ReadonlyMap<string, HabitStatus>, today: string, recoveryDays: ReadonlySet<string>, firstDay: string): boolean {
  let missed = 0;
  for (let i = 1; i <= 60 && missed < 3; i++) {
    const date = shiftDate(today, -i);
    if (date < firstDay) return false;
    if (!isHabitDue(habit, date) || recoveryDays.has(date)) continue;
    const s = logs.get(date);
    if (s === 'rest') continue;
    if (s === 'full' || s === 'minimal') return false;
    missed++;
  }
  return missed >= 3;
}

/** Data utworzenia rekordu z UUID v7 (pierwsze 48 bitów to znacznik czasu w ms). */
export function createdDateFromId(id: string, toLocal: (d: Date) => string): string | null {
  const hex = id.replace(/-/g, '').slice(0, 12);
  if (!/^[0-9a-f]{12}$/i.test(hex) || id[14] !== '7') return null;
  return toLocal(new Date(parseInt(hex, 16)));
}
