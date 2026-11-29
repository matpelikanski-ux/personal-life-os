import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { LifeOsDB } from '../db/local';
import { save } from '../db/repo';
import { TABLES } from '../domain/schema';
import { taskDraft } from '../test/factories';
import { exportAll, importBackup } from './backup';

let a: LifeOsDB;
let b: LifeOsDB;
beforeEach(() => {
  a = new LifeOsDB(`a-${Math.random()}`);
  b = new LifeOsDB(`b-${Math.random()}`);
});
afterEach(async () => {
  await a.delete();
  await b.delete();
});

async function seed(db: LifeOsDB) {
  await save(db, 'tasks', taskDraft('t1', { title: 'Zadanie ąęł', due_date: '2028-02-29' }));
  await save(db, 'habits', { id: 'h1', name: 'Czytanie', area: 'rozwoj', full_version: '20 stron', min_version: '2 strony', days_mask: 127, goal_id: null, sort_order: 0, shugyo_start: null });
  await save(db, 'habit_logs', { id: 'h1_2026-11-29', habit_id: 'h1', date: '2026-11-29', status: 'minimal' });
  await save(db, 'days', { id: '2026-11-29', date: '2026-11-29', mode: 'limited', priorities: ['t1'], one_percent: '10 stron', one_percent_done: true, energy: 3, reflection_good: null, reflection_change: null, closed_at: null, score: 80 });
  await save(db, 'goals', { id: 'g1', title: 'Beta PFG', metric: '10 trenerów', quarter: '2027-Q1', status: 'active', progress: 10 });
  await save(db, 'profiles', { id: 'profile', work_start: '08:00', work_end: '16:00', sleep_start: '23:00', sleep_end: '06:30', buffer_pct: 20, morning_time: '06:45', evening_time: '21:30', weekly_review_dow: 7 });
}

describe('kopia zapasowa', () => {
  it('eksport → nowa baza → import odtwarza identyczne dane', async () => {
    await seed(a);
    const backup = await exportAll(a);
    const report = await importBackup(b, JSON.stringify(backup));
    expect(report.invalid).toEqual([]);
    expect(report.added).toBe(6);
    for (const t of TABLES) expect(await b.table(t).toArray()).toEqual(await a.table(t).toArray());
  });

  it('ponowny import tej samej kopii nie tworzy duplikatów', async () => {
    await seed(a);
    const text = JSON.stringify(await exportAll(a));
    await importBackup(b, text);
    const second = await importBackup(b, text);
    expect(second.added + second.updated).toBe(0);
    expect(second.skipped).toBe(6);
    expect(await b.tasks.count()).toBe(1);
  });

  it('nie nadpisuje nowszych danych lokalnych starszą kopią', async () => {
    await seed(a);
    const text = JSON.stringify(await exportAll(a));
    await importBackup(b, text);
    await save(b, 'tasks', taskDraft('t1', { title: 'nowsza lokalnie' }));
    await importBackup(b, text);
    expect((await b.tasks.get('t1'))?.title).toBe('nowsza lokalnie');
  });

  it('odrzuca uszkodzony plik i obcy format, raportuje błędne rekordy', async () => {
    await expect(importBackup(b, '{nie json')).rejects.toThrow(/JSON/);
    await expect(importBackup(b, JSON.stringify({ format: 'inny' }))).rejects.toThrow(/kopia/);
    const bad = { format: 'lifeos-backup', schemaVersion: 1, exportedAt: 'x', tables: { tasks: [{ id: 'x', title: '' }], hack: [] } };
    const report = await importBackup(b, JSON.stringify(bad));
    expect(report.invalid).toHaveLength(2);
    expect(await b.tasks.count()).toBe(0);
  });
});
