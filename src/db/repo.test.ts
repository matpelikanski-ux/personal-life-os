import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { LifeOsDB } from './local';
import { save, softDelete, ValidationError } from './repo';
import { clock } from '../lib/clock';
import { taskDraft } from '../test/factories';

let db: LifeOsDB;
const realNow = clock.now;
beforeEach(() => {
  db = new LifeOsDB(`repo-${Math.random()}`);
});
afterEach(async () => {
  clock.now = realNow;
  await db.delete();
});

describe('zapis lokalny', () => {
  it('zapisuje rekord i dodaje go do kolejki synchronizacji', async () => {
    await save(db, 'tasks', taskDraft('t1', { title: '  Konspekt treningu  ' }));
    expect((await db.tasks.get('t1'))?.title).toBe('Konspekt treningu');
    expect(await db.outbox.count()).toBe(1);
  });

  it('odrzuca niepoprawne dane i niczego nie zapisuje', async () => {
    await expect(save(db, 'tasks', taskDraft('t1', { title: '   ' }))).rejects.toBeInstanceOf(ValidationError);
    await expect(save(db, 'tasks', taskDraft('t2', { due_date: '2027-02-29' }))).rejects.toThrow(/data/i);
    await expect(save(db, 'tasks', taskDraft('t3', { estimate_min: -5 }))).rejects.toBeInstanceOf(ValidationError);
    expect(await db.tasks.count()).toBe(0);
    expect(await db.outbox.count()).toBe(0);
  });

  it('znacznik zmiany rośnie nawet przy cofniętym zegarze', async () => {
    clock.now = () => new Date('2026-11-29T12:00:00Z');
    const a = await save(db, 'tasks', taskDraft('t1'));
    clock.now = () => new Date('2026-11-29T11:00:00Z');
    const b = await save(db, 'tasks', taskDraft('t1', { title: 'zmiana' }));
    expect(b.updated_at > a.updated_at).toBe(true);
  });

  it('wielokrotna edycja tego samego rekordu = jeden wpis w kolejce', async () => {
    await save(db, 'tasks', taskDraft('t1'));
    await save(db, 'tasks', taskDraft('t1', { title: 'b' }));
    await save(db, 'tasks', taskDraft('t1', { title: 'c' }));
    expect(await db.outbox.count()).toBe(1);
  });

  it('usuwanie jest miękkie', async () => {
    await save(db, 'tasks', taskDraft('t1'));
    await softDelete(db, 'tasks', 't1');
    expect((await db.tasks.get('t1'))?.deleted_at).not.toBeNull();
  });
});
