import { isoWeekday, shiftDate } from './dates';
import type { Day, Habit, HabitLog, Task } from './schema';

export type DayMode = Day['mode'];
export type HabitStatus = HabitLog['status'];

export const MODE_LABELS: Record<DayMode, string> = {
  normal: 'Normalny',
  limited: 'Ograniczony',
  recovery: 'Regeneracja',
};

export const MODE_HINTS: Record<DayMode, string> = {
  normal: 'Pełny plan: priorytety, nawyki w wersji pełnej i działanie 1%.',
  limited: 'Mniej czasu lub energii: nawyki w wersji minimum liczą się w pełni.',
  recovery: 'Dzień na odpoczynek. Bez oczekiwań, seria nawyków się nie przerywa.',
};

export const STATUS_LABELS: Record<HabitStatus, string> = {
  full: 'Pełne',
  minimal: 'Minimum',
  rest: 'Odpoczynek',
  skipped: 'Pominięte',
};

/** Bit dnia tygodnia w masce nawyku: poniedziałek = 1, wtorek = 2, … niedziela = 64. */
export const weekdayBit = (weekday: number): number => 1 << (weekday - 1);
export const ALL_DAYS_MASK = 127;
export const WEEKDAY_SHORT = ['Pn', 'Wt', 'Śr', 'Cz', 'Pt', 'So', 'Nd'] as const;

export function isHabitDue(habit: Habit, date: string): boolean {
  return habit.deleted_at === null && (habit.days_mask & weekdayBit(isoWeekday(date))) !== 0;
}

/** Pusty dzień: tworzony przy pierwszej zmianie na ekranie „Dziś”. Id dnia = data. */
export function emptyDay(date: string): Omit<Day, 'updated_at' | 'deleted_at'> {
  return {
    id: date,
    date,
    mode: 'normal',
    priorities: [],
    one_percent: null,
    one_percent_done: false,
    energy: null,
    reflection_good: null,
    reflection_change: null,
    closed_at: null,
    score: null,
  };
}

export interface ScoreInput {
  day: Pick<Day, 'mode' | 'priorities' | 'one_percent' | 'one_percent_done'>;
  /** Zadania wskazane jako priorytety (brakujące lub usunięte są pomijane). */
  priorityTasks: Pick<Task, 'id' | 'status' | 'deleted_at'>[];
  /** Nawyki zaplanowane na ten dzień. */
  habits: Pick<Habit, 'id'>[];
  /** Wpisy nawyków z tego dnia. */
  logs: Pick<HabitLog, 'habit_id' | 'status'>[];
}

export interface ScoreParts {
  /** Udział 0–1 każdego składnika albo null, gdy składnika dziś nie ma. */
  priorities: number | null;
  habits: number | null;
  onePercent: number | null;
  /** Wynik 0–100 albo null (dzień regeneracji lub brak jakiegokolwiek składnika). */
  score: number | null;
}

const WEIGHTS = { priorities: 40, habits: 40, onePercent: 20 } as const;

/**
 * Daily Score: priorytety 40%, nawyki 40%, działanie 1% 20%.
 * Brakujący składnik nie obniża wyniku — wagi pozostałych są przeliczane.
 * W trybie „ograniczony” wersja minimum nawyku liczy się w pełni; „odpoczynek” wyłącza nawyk z wyniku.
 */
export function dailyScore({ day, priorityTasks, habits, logs }: ScoreInput): ScoreParts {
  const live = priorityTasks.filter((t) => t.deleted_at === null && day.priorities.includes(t.id));
  const priorities = live.length ? live.filter((t) => t.status === 'done').length / live.length : null;

  const byHabit = new Map(logs.map((l) => [l.habit_id, l.status]));
  const counted = habits.filter((h) => byHabit.get(h.id) !== 'rest');
  const habitValue = (s: HabitStatus | undefined) => (s === 'full' ? 1 : s === 'minimal' ? (day.mode === 'limited' ? 1 : 0.5) : 0);
  const habitsPart = counted.length ? counted.reduce((sum, h) => sum + habitValue(byHabit.get(h.id)), 0) / counted.length : null;

  const onePercent = day.one_percent?.trim() ? (day.one_percent_done ? 1 : 0) : null;

  if (day.mode === 'recovery') return { priorities, habits: habitsPart, onePercent, score: null };

  const parts = [
    [priorities, WEIGHTS.priorities],
    [habitsPart, WEIGHTS.habits],
    [onePercent, WEIGHTS.onePercent],
  ] as const;
  const present = parts.filter(([v]) => v !== null) as [number, number][];
  const totalWeight = present.reduce((s, [, w]) => s + w, 0);
  const score = totalWeight ? Math.round((present.reduce((s, [v, w]) => s + v * w, 0) / totalWeight) * 100) : null;
  return { priorities, habits: habitsPart, onePercent, score };
}

/**
 * Seria nawyku: kolejne zaplanowane dni z wpisem „pełne” lub „minimum”.
 * Dni niezaplanowane, „odpoczynek” i dni w trybie regeneracji nie przerywają serii.
 * Dzisiejszy dzień bez wpisu też jej nie przerywa (dzień jeszcze trwa).
 */
export function habitStreak(
  habit: Habit,
  logsByDate: ReadonlyMap<string, HabitStatus>,
  today: string,
  recoveryDays: ReadonlySet<string> = new Set(),
  maxDays = 400,
): number {
  let streak = 0;
  for (let i = 0; i < maxDays; i++) {
    const date = shiftDate(today, -i);
    if (!isHabitDue(habit, date)) continue;
    const status = logsByDate.get(date);
    if (status === 'full' || status === 'minimal') {
      streak++;
      continue;
    }
    if (status === 'rest' || recoveryDays.has(date)) continue;
    if (i === 0 && status === undefined) continue;
    break;
  }
  return streak;
}

/** Siatka heatmapy: `weeks` kolumn (od najstarszej), w każdej 7 dni od poniedziałku. Dni przyszłe = null. */
export function heatmapWeeks(today: string, weeks = 8): (string | null)[][] {
  const monday = shiftDate(today, -(isoWeekday(today) - 1));
  const start = shiftDate(monday, -7 * (weeks - 1));
  return Array.from({ length: weeks }, (_, w) =>
    Array.from({ length: 7 }, (_, d) => {
      const date = shiftDate(start, w * 7 + d);
      return date > today ? null : date;
    }),
  );
}

/** Podsumowanie planu dnia: suma szacowanego czasu zadań na dziś. */
export function plannedMinutes(tasks: Pick<Task, 'estimate_min' | 'status'>[]): number {
  return tasks.filter((t) => t.status === 'open').reduce((s, t) => s + (t.estimate_min ?? 0), 0);
}

export function formatMinutes(min: number): string {
  const h = Math.floor(min / 60);
  const m = min % 60;
  return h ? (m ? `${h} h ${m} min` : `${h} h`) : `${m} min`;
}
