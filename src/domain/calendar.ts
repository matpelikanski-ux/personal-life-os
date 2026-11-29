import { TZDate } from '@date-fns/tz';
import { format } from 'date-fns';
import { APP_TIME_ZONE, shiftDate } from './dates';

/** Wydarzenie z kalendarza przycięte do jednego dnia (minuty od północy, czas Europe/Warsaw). */
export interface CalEvent {
  id: string;
  title: string;
  /** null = wydarzenie całodniowe (nie zajmuje godzin w planie). */
  start: number | null;
  end: number | null;
}

/** Fragment odpowiedzi Google Calendar API (events.list). */
export interface ApiEvent {
  id?: string;
  summary?: string;
  status?: string;
  transparency?: string;
  start?: { date?: string; dateTime?: string };
  end?: { date?: string; dateTime?: string };
}

/** GG:MM → minuty od północy (lokalna kopia, by uniknąć cyklu importów z plan.ts). */
const minutesOf = (hhmm: string): number => {
  const [h, m] = hhmm.split(':').map(Number) as [number, number];
  return h * 60 + m;
};
const parts = (date: string) => date.split('-').map(Number) as [number, number, number];

/** Początek dnia w strefie aplikacji jako ISO (do parametrów timeMin/timeMax). */
export function dayStartIso(date: string): string {
  const [y, m, d] = parts(date);
  return new Date(new TZDate(y, m - 1, d, 0, 0, 0, APP_TIME_ZONE).getTime()).toISOString();
}

const local = (iso: string) => {
  const t = new TZDate(new Date(iso).getTime(), APP_TIME_ZONE);
  return { date: format(t, 'yyyy-MM-dd'), min: minutesOf(format(t, 'HH:mm')) };
};

/**
 * Zamienia wydarzenia z API na listę dla danego dnia: odrzuca odwołane, przycina wydarzenia
 * przechodzące przez północ, sortuje (całodniowe na początku).
 */
export function eventsForDay(items: readonly ApiEvent[], date: string): CalEvent[] {
  const out: CalEvent[] = [];
  for (const it of items) {
    if (it.status === 'cancelled' || !it.start || !it.end) continue;
    const title = it.summary?.trim() || '(bez tytułu)';
    const id = it.id ?? `${title}-${it.start.dateTime ?? it.start.date}`;
    if (it.start.date && it.end.date) {
      // całodniowe: koniec jest wyłączny
      if (it.start.date <= date && date < it.end.date) out.push({ id, title, start: null, end: null });
      continue;
    }
    if (!it.start.dateTime || !it.end.dateTime) continue;
    const s = local(it.start.dateTime);
    const e = local(it.end.dateTime);
    if (s.date > date || e.date < date || (e.date === date && e.min === 0 && s.date < date)) continue;
    const start = s.date < date ? 0 : s.min;
    const end = e.date > date ? 1440 : e.min;
    if (end <= start) continue;
    out.push({ id, title, start, end });
  }
  return out.sort((a, b) => (a.start ?? -1) - (b.start ?? -1) || a.title.localeCompare(b.title, 'pl'));
}

/** Okno czasu [od, do) w minutach; okno przez północ jest dzielone na dwa. */
function windowParts(from: string, to: string): [number, number][] {
  const a = minutesOf(from);
  const b = minutesOf(to);
  return a < b ? [[a, b]] : [[a, 1440], [0, b]];
}

/** Suma minut zajętych przez wydarzenia (nakładające się liczone raz) w podanym oknie. */
export function busyMinutes(events: readonly CalEvent[], from: string, to: string): number {
  const timed = events.filter((e) => e.start !== null && e.end !== null).map((e) => [e.start!, e.end!] as [number, number]);
  const merged: [number, number][] = [];
  for (const [s, e] of timed.sort((x, y) => x[0] - y[0])) {
    const last = merged[merged.length - 1];
    if (last && s <= last[1]) last[1] = Math.max(last[1], e);
    else merged.push([s, e]);
  }
  let sum = 0;
  for (const [ws, we] of windowParts(from, to)) for (const [s, e] of merged) sum += Math.max(0, Math.min(e, we) - Math.max(s, ws));
  return sum;
}

/** Wydarzenie do utworzenia z zadania: data, godzina startu, długość. */
export function eventBody(title: string, date: string, time: string, minutes: number) {
  const startMin = minutesOf(time);
  const endTotal = startMin + minutes;
  const endDate = shiftDate(date, Math.floor(endTotal / 1440));
  const endMin = endTotal % 1440;
  const hhmm = (m: number) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
  return {
    summary: title,
    start: { dateTime: `${date}T${hhmm(startMin)}:00`, timeZone: APP_TIME_ZONE },
    end: { dateTime: `${endDate}T${hhmm(endMin)}:00`, timeZone: APP_TIME_ZONE },
    source: { title: 'Life OS', url: 'https://personal-life-os-592.pages.dev/zadania' },
  };
}
