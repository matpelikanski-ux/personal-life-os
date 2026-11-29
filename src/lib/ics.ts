import { localDate, shiftDate } from '../domain/dates';
import type { Profile } from '../domain/schema';

const BYDAY = ['MO', 'TU', 'WE', 'TH', 'FR', 'SA', 'SU'] as const;

const VTIMEZONE = [
  'BEGIN:VTIMEZONE',
  'TZID:Europe/Warsaw',
  'BEGIN:DAYLIGHT',
  'TZOFFSETFROM:+0100',
  'TZOFFSETTO:+0200',
  'TZNAME:CEST',
  'DTSTART:19700329T020000',
  'RRULE:FREQ=YEARLY;BYMONTH=3;BYDAY=-1SU',
  'END:DAYLIGHT',
  'BEGIN:STANDARD',
  'TZOFFSETFROM:+0200',
  'TZOFFSETTO:+0100',
  'TZNAME:CET',
  'DTSTART:19701025T030000',
  'RRULE:FREQ=YEARLY;BYMONTH=10;BYDAY=-1SU',
  'END:STANDARD',
  'END:VTIMEZONE',
];

/** Tekst w ICS: ukośnik, przecinek, średnik i nowa linia muszą być poprzedzone ukośnikiem (RFC 5545 §3.3.11). */
const esc = (s: string) => s.replace(/\\/g, '\\\\').replace(/[,;]/g, (c) => `\\${c}`).replace(/\n/g, '\\n');

/** Zawijanie linii do 75 bajtów UTF-8 (RFC 5545 §3.1). */
export function fold(line: string): string {
  const out: string[] = [];
  let cur = '';
  let bytes = 0;
  for (const ch of line) {
    const b = new TextEncoder().encode(ch).length;
    if (bytes + b > (out.length ? 74 : 75)) {
      out.push(cur);
      cur = '';
      bytes = 0;
    }
    cur += ch;
    bytes += b;
  }
  out.push(cur);
  return out.join('\r\n ');
}

const stamp = (d: Date) => d.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
const local = (date: string, hhmm: string) => `${date.replace(/-/g, '')}T${hhmm.replace(':', '')}00`;

interface Ev {
  uid: string;
  title: string;
  time: string;
  minutes: number;
  rrule: string;
  description: string;
}

/** Plik kalendarza z przypomnieniami rytuałów (bez serwera i bez powiadomień push). */
export function buildIcs(profile: Pick<Profile, 'morning_time' | 'evening_time' | 'weekly_review_dow'>, appUrl: string, startDate: string, now: Date): string {
  const events: Ev[] = [];
  if (profile.morning_time)
    events.push({ uid: 'morning', title: 'Daily 1%: plan dnia', time: profile.morning_time, minutes: 5, rrule: 'FREQ=DAILY', description: `Tryb dnia, 3 priorytety i działanie 1%.\n${appUrl}/dzis` });
  if (profile.evening_time)
    events.push({ uid: 'evening', title: 'Daily 1%: zamknięcie dnia', time: profile.evening_time, minutes: 5, rrule: 'FREQ=DAILY', description: `Odhacz nawyki, energia i dwa pytania.\n${appUrl}/dzis` });
  const reviewTime = profile.evening_time ?? profile.morning_time;
  if (reviewTime)
    events.push({
      uid: 'weekly',
      title: 'Daily 1%: przegląd tygodnia',
      time: reviewTime,
      minutes: 20,
      rrule: `FREQ=WEEKLY;BYDAY=${BYDAY[profile.weekly_review_dow - 1]}`,
      description: `Wyniki tygodnia, cele kwartalne, jedno usprawnienie.\n${appUrl}/tydzien`,
    });

  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Life OS//Daily 1%//PL', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH', 'X-WR-CALNAME:Life OS · Daily 1%', ...VTIMEZONE];
  for (const e of events) {
    const end = new Date(Date.UTC(2000, 0, 1, ...(e.time.split(':').map(Number) as [number, number])) + e.minutes * 60000);
    const endTime = `${String(end.getUTCHours()).padStart(2, '0')}:${String(end.getUTCMinutes()).padStart(2, '0')}`;
    const endDate = end.getUTCDate() > 1 ? shiftDate(startDate, 1) : startDate;
    lines.push(
      'BEGIN:VEVENT',
      `UID:lifeos-${e.uid}@daily-1-percent`,
      `DTSTAMP:${stamp(now)}`,
      `DTSTART;TZID=Europe/Warsaw:${local(startDate, e.time)}`,
      `DTEND;TZID=Europe/Warsaw:${local(endDate, endTime)}`,
      `RRULE:${e.rrule}`,
      `SUMMARY:${esc(e.title)}`,
      `DESCRIPTION:${esc(e.description)}`,
      `URL:${appUrl}/dzis`,
      'TRANSP:TRANSPARENT',
      'BEGIN:VALARM',
      'ACTION:DISPLAY',
      `DESCRIPTION:${esc(e.title)}`,
      'TRIGGER:PT0M',
      'END:VALARM',
      'END:VEVENT',
    );
  }
  lines.push('END:VCALENDAR');
  return lines.map(fold).join('\r\n') + '\r\n';
}

export function downloadIcs(profile: Pick<Profile, 'morning_time' | 'evening_time' | 'weekly_review_dow'>, appUrl: string): void {
  const blob = new Blob([buildIcs(profile, appUrl, localDate(), new Date())], { type: 'text/calendar;charset=utf-8' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = 'life-os-przypomnienia.ics';
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
