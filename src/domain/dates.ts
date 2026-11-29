import { TZDate } from '@date-fns/tz';
import { addDays, format } from 'date-fns';

export const APP_TIME_ZONE = 'Europe/Warsaw';

/** Data kalendarzowa (YYYY-MM-DD) w strefie Europe/Warsaw dla danej chwili. */
export function localDate(at: Date = new Date(), timeZone: string = APP_TIME_ZONE): string {
  return format(new TZDate(at.getTime(), timeZone), 'yyyy-MM-dd');
}

/** Przesuwa datę kalendarzową o n dni (bez udziału godzin, więc odporne na zmianę czasu). */
export function shiftDate(date: string, days: number): string {
  const [y, m, d] = date.split('-').map(Number) as [number, number, number];
  return format(addDays(new Date(Date.UTC(y, m - 1, d, 12)), days), 'yyyy-MM-dd');
}

/** Dzień tygodnia 1 = poniedziałek … 7 = niedziela. */
export function isoWeekday(date: string): number {
  const [y, m, d] = date.split('-').map(Number) as [number, number, number];
  const js = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
  return js === 0 ? 7 : js;
}

export const isValidDate = (date: string): boolean => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return false;
  const [y, m, d] = date.split('-').map(Number) as [number, number, number];
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
};
