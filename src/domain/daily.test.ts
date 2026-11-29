import { describe, expect, it } from 'vitest';
import { dailyScore, habitStreak, heatmapWeeks, isHabitDue, weekdayBit, formatMinutes, type ScoreInput } from './daily';
import type { Habit, HabitLog } from './schema';

const habit = (id: string, over: Partial<Habit> = {}): Habit => ({
  id,
  name: id,
  area: 'zdrowie',
  full_version: null,
  min_version: null,
  days_mask: 127,
  goal_id: null,
  sort_order: 0,
  updated_at: '2026-11-01T00:00:00.000Z',
  deleted_at: null,
  shugyo_start: null,
  ...over,
});

const base = (over: Partial<ScoreInput> = {}): ScoreInput => ({
  day: { mode: 'normal', priorities: [], one_percent: null, one_percent_done: false },
  priorityTasks: [],
  habits: [],
  logs: [],
  ...over,
});

describe('dailyScore', () => {
  it('liczy wagi 40/40/20', () => {
    const r = dailyScore(
      base({
        day: { mode: 'normal', priorities: ['a', 'b'], one_percent: 'Czytanie', one_percent_done: true },
        priorityTasks: [
          { id: 'a', status: 'done', deleted_at: null },
          { id: 'b', status: 'open', deleted_at: null },
        ],
        habits: [{ id: 'h1' }, { id: 'h2' }],
        logs: [{ habit_id: 'h1', status: 'full' }],
      }),
    );
    // 0.5*40 + 0.5*40 + 1*20 = 60
    expect(r.score).toBe(60);
  });

  it('przelicza wagi, gdy składnika brakuje', () => {
    const r = dailyScore(base({ habits: [{ id: 'h' }], logs: [{ habit_id: 'h', status: 'full' }] }));
    expect(r.priorities).toBeNull();
    expect(r.onePercent).toBeNull();
    expect(r.score).toBe(100);
  });

  it('minimum liczy się w połowie w trybie normalnym i w pełni w ograniczonym', () => {
    const input = base({ habits: [{ id: 'h' }], logs: [{ habit_id: 'h', status: 'minimal' }] });
    expect(dailyScore(input).score).toBe(50);
    expect(dailyScore({ ...input, day: { ...input.day, mode: 'limited' } }).score).toBe(100);
  });

  it('odpoczynek wyłącza nawyk z wyniku, pominięcie daje 0', () => {
    const r = dailyScore(
      base({ habits: [{ id: 'a' }, { id: 'b' }], logs: [{ habit_id: 'a', status: 'rest' }, { habit_id: 'b', status: 'skipped' }] }),
    );
    expect(r.habits).toBe(0);
    expect(dailyScore(base({ habits: [{ id: 'a' }], logs: [{ habit_id: 'a', status: 'rest' }] })).score).toBeNull();
  });

  it('dzień regeneracji nie ma wyniku', () => {
    const r = dailyScore(base({ day: { mode: 'recovery', priorities: [], one_percent: 'x', one_percent_done: true } }));
    expect(r.score).toBeNull();
  });

  it('pomija usunięte priorytety i pusty tekst działania 1%', () => {
    const r = dailyScore(
      base({
        day: { mode: 'normal', priorities: ['a'], one_percent: '   ', one_percent_done: true },
        priorityTasks: [{ id: 'a', status: 'done', deleted_at: '2026-11-29T10:00:00.000Z' }],
      }),
    );
    expect(r).toEqual({ priorities: null, habits: null, onePercent: null, score: null });
  });
});

describe('nawyki w kalendarzu', () => {
  it('maska dni tygodnia', () => {
    const weekdays = habit('h', { days_mask: weekdayBit(1) | weekdayBit(3) | weekdayBit(5) });
    expect(isHabitDue(weekdays, '2026-11-30')).toBe(true); // poniedziałek
    expect(isHabitDue(weekdays, '2026-12-01')).toBe(false); // wtorek
    expect(isHabitDue(habit('x', { deleted_at: '2026-11-01T00:00:00.000Z' }), '2026-11-30')).toBe(false);
  });

  it('seria: dzisiejszy brak wpisu, odpoczynek, regeneracja i dni wolne nie przerywają', () => {
    const logs = new Map<string, HabitLog['status']>([
      ['2026-11-28', 'full'],
      ['2026-11-27', 'rest'],
      ['2026-11-26', 'minimal'],
      ['2026-11-24', 'full'],
      ['2026-11-23', 'skipped'],
      ['2026-11-22', 'full'],
    ]);
    expect(habitStreak(habit('h'), logs, '2026-11-29', new Set(['2026-11-25']))).toBe(3);
    expect(habitStreak(habit('h'), logs, '2026-11-29')).toBe(2);
    // 25.11 to środa: nawyk bez środy liczy 28, 26, 24 i zatrzymuje się na pominięciu 23.11
    const noWed = habit('h', { days_mask: 127 & ~weekdayBit(3) });
    expect(habitStreak(noWed, logs, '2026-11-29')).toBe(3);
  });

  it('heatmapa: 8 tygodni od poniedziałku, przyszłe dni puste', () => {
    const grid = heatmapWeeks('2026-11-26'); // czwartek
    expect(grid).toHaveLength(8);
    expect(grid[0]![0]).toBe('2026-10-05');
    expect(grid[7]![3]).toBe('2026-11-26');
    expect(grid[7]![4]).toBeNull();
  });

  it('formatuje czas', () => {
    expect(formatMinutes(45)).toBe('45 min');
    expect(formatMinutes(120)).toBe('2 h');
    expect(formatMinutes(135)).toBe('2 h 15 min');
  });
});
