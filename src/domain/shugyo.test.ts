import { describe, expect, it } from 'vitest';
import { shiftDate } from './dates';
import type { HabitLog } from './schema';
import { activeShugyo, SHUGYO_DAYS, shugyoProgress } from './shugyo';

type S = HabitLog['status'];
const logs = (entries: [string, S][]) => new Map<string, S>(entries);
const run = (start: string, n: number, status: S = 'full'): [string, S][] =>
  Array.from({ length: n }, (_, i) => [shiftDate(start, i), status]);

describe('shugyoProgress', () => {
  it('liczy kolejne zaliczone dni, minimum też zalicza', () => {
    const p = shugyoProgress('2026-12-01', logs([['2026-12-01', 'full'], ['2026-12-02', 'minimal'], ['2026-12-03', 'full']]), '2026-12-03');
    expect(p).toMatchObject({ current: 3, best: 3, resets: 0, todayDone: true, completedOn: null });
  });

  it('dzisiejszy dzień bez wpisu nie resetuje serii', () => {
    const p = shugyoProgress('2026-12-01', logs(run('2026-12-01', 2)), '2026-12-03');
    expect(p).toMatchObject({ current: 2, resets: 0, todayDone: false });
  });

  it('pominięty dzień wraca do dnia 1 i zapamiętuje najlepszą serię', () => {
    const p = shugyoProgress('2026-12-01', logs([...run('2026-12-01', 5), ...run('2026-12-07', 2)]), '2026-12-08');
    expect(p).toMatchObject({ current: 2, best: 5, resets: 1, lastReset: '2026-12-06' });
  });

  it('odpoczynek i pominięcie też resetują, bez wyjątków', () => {
    expect(shugyoProgress('2026-12-01', logs([['2026-12-01', 'full'], ['2026-12-02', 'rest']]), '2026-12-03').current).toBe(0);
    expect(shugyoProgress('2026-12-01', logs([['2026-12-01', 'full'], ['2026-12-02', 'skipped']]), '2026-12-02').current).toBe(1);
    expect(shugyoProgress('2026-12-01', logs([['2026-12-01', 'full'], ['2026-12-02', 'skipped']]), '2026-12-03')).toMatchObject({ current: 0, resets: 1 });
  });

  it('kilka pominiętych dni z rzędu to jeden reset', () => {
    const p = shugyoProgress('2026-12-01', logs([['2026-12-01', 'full'], ['2026-12-05', 'full']]), '2026-12-05');
    expect(p).toMatchObject({ current: 1, resets: 1, lastReset: '2026-12-04' });
  });

  it('kończy się po 100 dniach i nie liczy dalej', () => {
    const p = shugyoProgress('2026-01-01', logs(run('2026-01-01', 120)), shiftDate('2026-01-01', 119));
    expect(p.current).toBe(SHUGYO_DAYS);
    expect(p.completedOn).toBe(shiftDate('2026-01-01', 99));
  });

  it('przejście przez zmianę czasu nie gubi dni', () => {
    const p = shugyoProgress('2026-10-24', logs(run('2026-10-24', 4)), '2026-10-27');
    expect(p.current).toBe(4);
  });

  it('start w przyszłości daje zero', () => {
    expect(shugyoProgress('2026-12-10', new Map(), '2026-12-01').current).toBe(0);
  });
});

describe('activeShugyo', () => {
  const base = { area: 'rozwoj', full_version: null, min_version: null, days_mask: 127, goal_id: null, sort_order: 0, updated_at: '2026-12-01T00:00:00Z' } as const;
  it('pomija usunięte nawyki i te bez startu', () => {
    const habits = [
      { ...base, id: 'a', name: 'A', deleted_at: null, shugyo_start: null },
      { ...base, id: 'b', name: 'B', deleted_at: '2026-12-01T00:00:00Z', shugyo_start: '2026-12-01' },
      { ...base, id: 'c', name: 'C', deleted_at: null, shugyo_start: '2026-12-01' },
    ];
    expect(activeShugyo(habits)?.id).toBe('c');
  });
});

describe('schemat nawyku', () => {
  it('starsze rekordy bez pola shugyo_start dostają null', async () => {
    const { habitSchema } = await import('./schema');
    const parsed = habitSchema.parse({ id: 'h', name: 'H', area: 'zdrowie', full_version: null, min_version: null, days_mask: 127, goal_id: null, sort_order: 0, updated_at: '2026-12-01T00:00:00Z', deleted_at: null });
    expect(parsed.shugyo_start).toBeNull();
  });
});
