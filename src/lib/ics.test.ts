import { describe, expect, it } from 'vitest';
import { buildIcs, fold } from './ics';

const now = new Date('2026-11-29T18:00:00Z');

describe('buildIcs', () => {
  it('tworzy codzienne rytuały i przegląd tygodnia w strefie Europe/Warsaw', () => {
    const ics = buildIcs({ morning_time: '06:30', evening_time: '21:30', weekly_review_dow: 7 }, 'https://app.example', '2026-11-30', now);
    expect(ics.startsWith('BEGIN:VCALENDAR\r\n')).toBe(true);
    expect(ics.endsWith('END:VCALENDAR\r\n')).toBe(true);
    expect(ics.match(/BEGIN:VEVENT/g)).toHaveLength(3);
    expect(ics).toContain('DTSTART;TZID=Europe/Warsaw:20261130T063000');
    expect(ics).toContain('DTEND;TZID=Europe/Warsaw:20261130T063500');
    expect(ics).toContain('RRULE:FREQ=WEEKLY;BYDAY=SU');
    expect(ics).toContain('TZID:Europe/Warsaw');
    expect(ics).toContain('DTSTAMP:20261129T180000Z');
    // każda linia po rozwinięciu zawinięć ma CRLF, bez gołych \n
    expect(ics.replace(/\r\n/g, '')).not.toContain('\n');
  });

  it('pomija brakujące godziny', () => {
    const ics = buildIcs({ morning_time: null, evening_time: '23:58', weekly_review_dow: 1 }, 'https://a', '2026-11-30', now);
    expect(ics.match(/BEGIN:VEVENT/g)).toHaveLength(2);
    expect(ics).toContain('RRULE:FREQ=WEEKLY;BYDAY=MO');
    expect(ics).toContain('DTEND;TZID=Europe/Warsaw:20261201T000300'); // 23:58 + 5 min = następny dzień
  });

  it('zawija długie linie do 75 bajtów', () => {
    const folded = fold('DESCRIPTION:' + 'ż'.repeat(60));
    for (const line of folded.split('\r\n')) expect(new TextEncoder().encode(line).length).toBeLessThanOrEqual(75);
    expect(folded.split('\r\n ').join('')).toBe('DESCRIPTION:' + 'ż'.repeat(60));
  });
});
