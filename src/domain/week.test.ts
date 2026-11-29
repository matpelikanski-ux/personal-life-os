import { describe, expect, it } from 'vitest';
import { emptyDay } from './daily';
import type { Day, Habit, HabitLog, Task } from './schema';
import { isoWeekNumber, quarterOf, scoreFor, weekStart, weekSummary } from './week';
import { taskDraft } from '../test/factories';

const ts = '2026-11-20T10:00:00.000Z';
const day = (date: string, over: Partial<Day> = {}): Day => ({ ...emptyDay(date), updated_at: ts, deleted_at: null, ...over });
const habit: Habit = { id: 'h', name: 'H', area: 'zdrowie', full_version: null, min_version: null, days_mask: 127, goal_id: null, sort_order: 0, updated_at: ts, deleted_at: null, shugyo_start: null };
const log = (date: string, status: HabitLog['status']): HabitLog => ({ id: `h_${date}`, habit_id: 'h', date, status, updated_at: ts, deleted_at: null });
const task = (id: string, over: Partial<Task> = {}): Task => ({ ...taskDraft(id), updated_at: ts, deleted_at: null, ...over });

describe('tydzień', () => {
  it('daty tygodnia, kwartał i numer tygodnia ISO', () => {
    expect(weekStart('2026-11-29')).toBe('2026-11-23');
    expect(weekStart('2026-11-23')).toBe('2026-11-23');
    expect(quarterOf('2026-11-29')).toBe('2026-Q4');
    expect(quarterOf('2026-01-01')).toBe('2026-Q1');
    expect(isoWeekNumber('2026-11-29')).toBe(48);
    expect(isoWeekNumber('2027-01-01')).toBe(53);
  });

  it('wynik zamkniętego dnia jest brany z zapisu', () => {
    const h = { days: [day('2026-11-24', { closed_at: ts, score: 77 })], tasks: [], habits: [habit], logs: [] };
    expect(scoreFor('2026-11-24', h)).toBe(77);
    expect(scoreFor('2026-11-25', h)).toBeNull(); // dzień bez danych
  });

  it('podsumowanie tygodnia pomija regenerację i odpoczynek', () => {
    const h = {
      days: [
        day('2026-11-23', { priorities: ['a', 'b'], one_percent: 'x', one_percent_done: true, closed_at: ts, score: 80 }),
        day('2026-11-24', { mode: 'recovery' }),
      ],
      tasks: [task('a', { status: 'done', done_at: '2026-11-23T12:00:00.000Z' }), task('b')],
      habits: [habit],
      logs: [log('2026-11-23', 'full'), log('2026-11-25', 'rest'), log('2026-11-26', 'skipped')],
    };
    const s = weekSummary('2026-11-23', '2026-11-26', h);
    expect(s.habitsDue).toBe(2); // 23 i 26 (24 regeneracja, 25 odpoczynek)
    expect(s.habitsDone).toBe(1);
    expect(s.prioritiesDone).toBe(1);
    expect(s.prioritiesTotal).toBe(2);
    expect(s.onePercentDone).toBe(1);
    expect(s.closedDays).toBe(1);
    expect(s.tasksDone).toBe(1);
    expect(s.scores.map((x) => x.score)).toEqual([80, null, null, 0, null, null, null]);
    expect(s.avgScore).toBe(40);
  });
});
