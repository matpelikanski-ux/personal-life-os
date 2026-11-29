import { describe, expect, it } from 'vitest';
import { busyMinutes, dayStartIso, eventBody, eventsForDay } from './calendar';

describe('eventsForDay', () => {
  it('zamienia czas na Europe/Warsaw, pomija odwołane i sortuje', () => {
    const ev = eventsForDay(
      [
        { id: 'b', summary: 'Trening', start: { dateTime: '2026-12-01T17:00:00+01:00' }, end: { dateTime: '2026-12-01T18:30:00+01:00' } },
        { id: 'a', summary: 'Spotkanie', start: { dateTime: '2026-12-01T08:00:00Z' }, end: { dateTime: '2026-12-01T09:00:00Z' } },
        { id: 'x', summary: 'Odwołane', status: 'cancelled', start: { dateTime: '2026-12-01T10:00:00+01:00' }, end: { dateTime: '2026-12-01T11:00:00+01:00' } },
        { id: 'c', summary: 'Urlop', start: { date: '2026-12-01' }, end: { date: '2026-12-02' } },
      ],
      '2026-12-01',
    );
    expect(ev).toEqual([
      { id: 'c', title: 'Urlop', start: null, end: null },
      { id: 'a', title: 'Spotkanie', start: 540, end: 600 },
      { id: 'b', title: 'Trening', start: 1020, end: 1110 },
    ]);
  });

  it('przycina wydarzenie przez północ i pomija kończące się o północy', () => {
    const items = [{ id: 'n', summary: 'Nocka', start: { dateTime: '2026-12-01T22:00:00+01:00' }, end: { dateTime: '2026-12-02T02:00:00+01:00' } }];
    expect(eventsForDay(items, '2026-12-01')[0]).toMatchObject({ start: 1320, end: 1440 });
    expect(eventsForDay(items, '2026-12-02')[0]).toMatchObject({ start: 0, end: 120 });
    const toMidnight = [{ id: 'm', start: { dateTime: '2026-12-01T22:00:00+01:00' }, end: { dateTime: '2026-12-02T00:00:00+01:00' } }];
    expect(eventsForDay(toMidnight, '2026-12-02')).toEqual([]);
    expect(eventsForDay(toMidnight, '2026-12-01')[0]).toMatchObject({ title: '(bez tytułu)', start: 1320, end: 1440 });
  });

  it('wydarzenie całodniowe kilkudniowe obejmuje dni bez ostatniego', () => {
    const items = [{ id: 'w', summary: 'Wyjazd', start: { date: '2026-12-01' }, end: { date: '2026-12-03' } }];
    expect(eventsForDay(items, '2026-12-02')).toHaveLength(1);
    expect(eventsForDay(items, '2026-12-03')).toHaveLength(0);
  });
});

describe('busyMinutes', () => {
  const ev = (start: number, end: number) => ({ id: `${start}`, title: 't', start, end });
  it('liczy nakładające się wydarzenia raz i tylko w oknie', () => {
    expect(busyMinutes([ev(540, 600), ev(570, 630), ev(1200, 1260)], '08:00', '16:00')).toBe(90);
    expect(busyMinutes([ev(540, 600), { id: 'd', title: 'cały dzień', start: null, end: null }], '07:00', '23:00')).toBe(60);
  });
  it('obsługuje okno przez północ', () => {
    expect(busyMinutes([ev(1380, 1440), ev(0, 60)], '22:00', '06:00')).toBe(120);
  });
});

describe('dayStartIso i eventBody', () => {
  it('północ w Warszawie zimą i latem', () => {
    expect(dayStartIso('2026-12-01')).toBe('2026-11-30T23:00:00.000Z');
    expect(dayStartIso('2026-07-01')).toBe('2026-06-30T22:00:00.000Z');
  });
  it('wydarzenie z zadania, także przez północ', () => {
    expect(eventBody('Oferta', '2026-12-01', '23:30', 60)).toMatchObject({
      start: { dateTime: '2026-12-01T23:30:00', timeZone: 'Europe/Warsaw' },
      end: { dateTime: '2026-12-02T00:30:00', timeZone: 'Europe/Warsaw' },
    });
  });
});
