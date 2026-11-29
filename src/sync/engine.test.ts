import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { LifeOsDB } from '../db/local';
import { save, softDelete } from '../db/repo';
import { clock } from '../lib/clock';
import { taskDraft } from '../test/factories';
import { MemoryRemote } from './remote';
import { syncOnce } from './engine';

let phone: LifeOsDB;
let laptop: LifeOsDB;
let server: MemoryRemote;
const realNow = clock.now;
const at = (iso: string) => {
  clock.now = () => new Date(iso);
};

beforeEach(() => {
  const n = Math.random();
  phone = new LifeOsDB(`phone-${n}`);
  laptop = new LifeOsDB(`laptop-${n}`);
  server = new MemoryRemote();
});
afterEach(async () => {
  clock.now = realNow;
  await phone.delete();
  await laptop.delete();
});

describe('synchronizacja dwóch urządzeń', () => {
  it('zmiany offline z obu urządzeń trafiają wszędzie', async () => {
    await save(phone, 'tasks', taskDraft('a', { title: 'z telefonu' }));
    await save(laptop, 'tasks', taskDraft('b', { title: 'z laptopa' }));
    await syncOnce(phone, server);
    await syncOnce(laptop, server);
    await syncOnce(phone, server);
    expect((await phone.tasks.toArray()).map((t) => t.id).sort()).toEqual(['a', 'b']);
    expect((await laptop.tasks.toArray()).map((t) => t.id).sort()).toEqual(['a', 'b']);
    expect(await phone.outbox.count()).toBe(0);
    expect(await laptop.outbox.count()).toBe(0);
  });

  it('równoczesna edycja: wygrywa nowsza zmiana, niezależnie od kolejności synchronizacji', async () => {
    at('2026-11-29T08:00:00Z');
    await save(phone, 'tasks', taskDraft('t', { title: 'v1' }));
    await syncOnce(phone, server);
    await syncOnce(laptop, server);

    at('2026-11-29T09:00:00Z');
    await save(laptop, 'tasks', taskDraft('t', { title: 'laptop 9:00' }));
    at('2026-11-29T09:05:00Z');
    await save(phone, 'tasks', taskDraft('t', { title: 'telefon 9:05' }));

    // telefon (nowsza zmiana) synchronizuje się pierwszy, laptop (starsza) drugi
    await syncOnce(phone, server);
    await syncOnce(laptop, server);
    await syncOnce(phone, server);
    expect((await phone.tasks.get('t'))?.title).toBe('telefon 9:05');
    expect((await laptop.tasks.get('t'))?.title).toBe('telefon 9:05');
    expect(await laptop.outbox.count()).toBe(0);
  });

  it('błąd sieci nie gubi zmian — zostają w kolejce do następnej próby', async () => {
    await save(phone, 'tasks', taskDraft('t'));
    server.failNext = true;
    await expect(syncOnce(phone, server)).rejects.toThrow();
    expect(await phone.outbox.count()).toBe(1);
    await syncOnce(phone, server);
    expect(await phone.outbox.count()).toBe(0);
    expect(server.data.size).toBe(1);
  });

  it('edycja w trakcie wysyłki pozostaje w kolejce', async () => {
    await save(phone, 'tasks', taskDraft('t', { title: 'przed' }));
    const original = server.push.bind(server);
    server.push = async (table, rows) => {
      await original(table, rows);
      await save(phone, 'tasks', taskDraft('t', { title: 'w trakcie' }));
    };
    await syncOnce(phone, server);
    expect(await phone.outbox.count()).toBe(1);
    server.push = original;
    await syncOnce(phone, server);
    await syncOnce(laptop, server);
    expect((await laptop.tasks.get('t'))?.title).toBe('w trakcie');
  });

  it('ten sam nawyk odhaczony tego samego dnia na dwóch urządzeniach = jeden wpis', async () => {
    const log = (status: 'full' | 'minimal') => ({ id: 'h1_2026-11-29', habit_id: 'h1', date: '2026-11-29', status });
    at('2026-11-29T07:00:00Z');
    await save(phone, 'habit_logs', log('minimal'));
    at('2026-11-29T20:00:00Z');
    await save(laptop, 'habit_logs', log('full'));
    await syncOnce(phone, server);
    await syncOnce(laptop, server);
    await syncOnce(phone, server);
    expect(await phone.habit_logs.count()).toBe(1);
    expect((await phone.habit_logs.get('h1_2026-11-29'))?.status).toBe('full');
  });

  it('usunięcie synchronizuje się na drugie urządzenie', async () => {
    await save(phone, 'tasks', taskDraft('t'));
    await syncOnce(phone, server);
    await syncOnce(laptop, server);
    await softDelete(laptop, 'tasks', 't');
    await syncOnce(laptop, server);
    await syncOnce(phone, server);
    expect((await phone.tasks.get('t'))?.deleted_at).not.toBeNull();
  });

  it('niepoprawny rekord z serwera jest odrzucany, a nie zapisywany', async () => {
    await server.push('tasks', [{ ...taskDraft('zly'), title: '', updated_at: '2026-11-29T10:00:00.000Z', deleted_at: null }]);
    const res = await syncOnce(phone, server);
    expect(res.rejected).toBe(1);
    expect(await phone.tasks.count()).toBe(0);
  });

  it('wiele stron pobierania (ponad 500 rekordów)', async () => {
    for (let i = 0; i < 1203; i++) await save(phone, 'tasks', taskDraft(`t${i}`));
    await syncOnce(phone, server);
    const res = await syncOnce(laptop, server);
    expect(res.pulled).toBe(1203);
    expect(await laptop.tasks.count()).toBe(1203);
  });
});
