import { describe, expect, it } from 'vitest';
import { localDate } from './dates';
import { uuidv7 } from './ids';
import { createdDateFromId, habitMissedThree, planCheck, span } from './plan';
import type { Habit } from './schema';

const profile = { work_start: '08:00', work_end: '16:00', sleep_start: '23:00', sleep_end: '07:00', buffer_pct: 20 };
const t = (area: 'praca' | 'dom', estimate_min: number, status: 'open' | 'done' = 'open') => ({ area, estimate_min, status });

describe('planCheck', () => {
  it('przedziały przez północ', () => {
    expect(span('22:00', '06:00')).toBe(480);
    expect(span('07:00', '23:00')).toBe(960);
  });

  it('dzień roboczy: praca vs godziny pracy, reszta vs czas wolny, bufor 20%', () => {
    const r = planCheck(profile, [t('praca', 300), t('dom', 200), t('dom', 999, 'done')], '2026-11-30');
    expect(r.work).toEqual({ planned: 300, capacity: 384 }); // 480 * 0.8
    expect(r.free).toEqual({ planned: 200, capacity: 384 }); // (960 - 480) * 0.8
    expect(r.overloaded).toBe(false);
    expect(planCheck(profile, [t('praca', 400)], '2026-11-30').overloaded).toBe(true);
  });

  it('weekend: brak pracy, wszystko z czasu wolnego', () => {
    const r = planCheck(profile, [t('praca', 100), t('dom', 100)], '2026-11-29');
    expect(r.work).toBeNull();
    expect(r.free).toEqual({ planned: 200, capacity: 768 });
  });

  it('wydarzenia z kalendarza zmniejszają czas w pracy i poza nią', () => {
    const ev = (start: number, end: number) => ({ id: `${start}`, title: 'e', start, end });
    // 09:00–10:00 w pracy, 18:00–20:00 po pracy, wydarzenie całodniowe nie zajmuje godzin
    const r = planCheck(profile, [t('praca', 300), t('dom', 200)], '2026-11-30', [ev(540, 600), ev(1080, 1200), { id: 'd', title: 'x', start: null, end: null }]);
    expect(r.busy).toEqual({ work: 60, free: 120 });
    expect(r.work).toEqual({ planned: 300, capacity: 336 }); // (480 - 60) * 0.8
    expect(r.free).toEqual({ planned: 200, capacity: 288 }); // (480 - 120) * 0.8
  });

  it('bez godzin w profilu nie ma ostrzeżenia o przeciążeniu', () => {
    const r = planCheck({ work_start: null, work_end: null, sleep_start: null, sleep_end: null, buffer_pct: 20 }, [t('dom', 2000)], '2026-11-30');
    expect(r.free.capacity).toBeNull();
    expect(r.overloaded).toBe(false);
  });
});

describe('ostrzeżenia nawyków', () => {
  const habit: Habit = { id: 'h', name: 'H', area: 'zdrowie', full_version: null, min_version: null, days_mask: 127, goal_id: null, sort_order: 0, updated_at: '2026-11-01T00:00:00.000Z', deleted_at: null, shugyo_start: null };
  it('3 zaplanowane dni bez wykonania', () => {
    const empty = new Map();
    expect(habitMissedThree(habit, empty, '2026-11-29', new Set(), '2026-11-01')).toBe(true);
    expect(habitMissedThree(habit, new Map([['2026-11-27', 'minimal']]), '2026-11-29', new Set(), '2026-11-01')).toBe(false);
    // odpoczynek (27) i regeneracja (28) są pomijane, więc liczą się 26, 25, 24
    expect(habitMissedThree(habit, new Map([['2026-11-27', 'rest']]), '2026-11-29', new Set(['2026-11-28']), '2026-11-01')).toBe(true);
    expect(habitMissedThree(habit, new Map([['2026-11-27', 'rest']]), '2026-11-29', new Set(['2026-11-28']), '2026-11-25')).toBe(false);
    expect(habitMissedThree(habit, empty, '2026-11-29', new Set(), '2026-11-27')).toBe(false); // nawyk za młody
  });

  it('odczytuje datę utworzenia z UUID v7', () => {
    const id = uuidv7(Date.UTC(2026, 10, 20, 12));
    expect(createdDateFromId(id, (d) => localDate(d))).toBe('2026-11-20');
    expect(createdDateFromId('nie-uuid', (d) => localDate(d))).toBeNull();
  });
});
