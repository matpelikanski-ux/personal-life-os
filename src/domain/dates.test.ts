import { describe, expect, it } from 'vitest';
import { isoWeekday, isValidDate, localDate, shiftDate } from './dates';

describe('daty w strefie Europe/Warsaw', () => {
  it('północ lokalna, a nie UTC, wyznacza dzień', () => {
    expect(localDate(new Date('2026-11-28T23:30:00Z'))).toBe('2026-11-29'); // 00:30 CET
    expect(localDate(new Date('2026-06-30T22:15:00Z'))).toBe('2026-07-01'); // 00:15 CEST
  });
  it('zmiana czasu: dni 23 h i 25 h', () => {
    expect(localDate(new Date('2026-03-29T00:59:00Z'))).toBe('2026-03-29'); // 01:59 CET
    expect(localDate(new Date('2026-03-29T01:00:00Z'))).toBe('2026-03-29'); // 03:00 CEST
    expect(localDate(new Date('2026-10-24T22:30:00Z'))).toBe('2026-10-25'); // 00:30 CEST
    expect(localDate(new Date('2026-10-25T22:59:00Z'))).toBe('2026-10-25'); // 23:59 CET
    expect(shiftDate('2026-03-28', 1)).toBe('2026-03-29');
    expect(shiftDate('2026-10-25', 1)).toBe('2026-10-26');
  });
  it('koniec miesiąca i rok przestępny', () => {
    expect(shiftDate('2026-01-31', 1)).toBe('2026-02-01');
    expect(shiftDate('2028-02-28', 1)).toBe('2028-02-29');
    expect(shiftDate('2027-02-28', 1)).toBe('2027-03-01');
    expect(shiftDate('2026-12-31', 1)).toBe('2027-01-01');
    expect(shiftDate('2026-03-01', -1)).toBe('2026-02-28');
  });
  it('dzień tygodnia 1–7', () => {
    expect(isoWeekday('2026-11-29')).toBe(7); // niedziela
    expect(isoWeekday('2026-11-30')).toBe(1);
  });
  it('walidacja dat', () => {
    expect(isValidDate('2028-02-29')).toBe(true);
    expect(isValidDate('2027-02-29')).toBe(false);
    expect(isValidDate('2026-13-01')).toBe(false);
    expect(isValidDate('29.11.2026')).toBe(false);
  });
});
