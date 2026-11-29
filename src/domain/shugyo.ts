import { shiftDate } from './dates';
import type { Habit, HabitLog } from './schema';

/** Test Shugyō: jeden nawyk codziennie przez 100 kolejnych dni. Pominięcie jednego dnia = powrót do dnia 1. */
export const SHUGYO_DAYS = 100;

export interface ShugyoProgress {
  /** Zaliczone dni w obecnym podejściu (0–100). */
  current: number;
  /** Najdłuższa seria od startu wyzwania. */
  best: number;
  /** Ile razy trzeba było zaczynać od dnia 1 (kilka pominiętych dni z rzędu = jeden reset). */
  resets: number;
  /** Data ostatniego resetu (dzień bez zaliczenia) albo null. */
  lastReset: string | null;
  /** Czy dzisiejszy dzień jest już zaliczony. */
  todayDone: boolean;
  /** Data osiągnięcia 100 dni albo null. */
  completedOn: string | null;
}

/** Zaliczenie = wersja pełna albo minimum. Odpoczynek, pominięcie i brak wpisu nie zaliczają dnia. */
export const shugyoPassed = (status: HabitLog['status'] | undefined): boolean => status === 'full' || status === 'minimal';

/**
 * Liczy postęp od dnia startu do dziś. Bez wyjątków: liczy się każdy dzień kalendarzowy,
 * niezależnie od harmonogramu nawyku i trybu dnia (także regeneracji).
 * Dzisiejszy dzień bez wpisu jeszcze nie resetuje serii, bo dzień trwa.
 */
export function shugyoProgress(start: string, logsByDate: ReadonlyMap<string, HabitLog['status']>, today: string): ShugyoProgress {
  const res: ShugyoProgress = { current: 0, best: 0, resets: 0, lastReset: null, todayDone: false, completedOn: null };
  if (start > today) return res;
  let prevMissed = false;
  for (let date = start; date <= today; date = shiftDate(date, 1)) {
    const passed = shugyoPassed(logsByDate.get(date));
    if (date === today) res.todayDone = passed;
    if (passed) {
      prevMissed = false;
      res.current++;
      res.best = Math.max(res.best, res.current);
      if (res.current >= SHUGYO_DAYS) {
        res.completedOn = date;
        break;
      }
    } else if (date !== today) {
      if (!prevMissed) res.resets++;
      prevMissed = true;
      res.current = 0;
      res.lastReset = date;
    }
  }
  return res;
}

/** Nawyk z aktywnym (rozpoczętym) Shugyō, jeśli istnieje. Aktywny może być tylko jeden. */
export const activeShugyo = (habits: readonly Habit[]): Habit | undefined =>
  habits.find((h) => h.deleted_at === null && Boolean(h.shugyo_start));
