-- Testy migracji: RLS, izolacja użytkowników (IDOR), ochrona przed nadpisaniem starszą wersją, ograniczenia.
-- Uruchamiane przez scripts/test-db.sh na czystej bazie. Każdy błąd przerywa skrypt (ON_ERROR_STOP).
\set ON_ERROR_STOP on
insert into auth.users values ('00000000-0000-0000-0000-00000000000a'), ('00000000-0000-0000-0000-00000000000b');

-- Użytkownik A tworzy dane
set role authenticated;
set request.jwt.claim.sub = '00000000-0000-0000-0000-00000000000a';
insert into public.tasks (id, updated_at, title, area) values ('t1', '2026-11-29T10:00:00Z', 'Zadanie A', 'praca');
insert into public.days (id, date, updated_at, priorities) values ('2026-11-29', '2026-11-29', now(), '{t1}');
insert into public.habit_logs (id, updated_at, habit_id, date, status) values ('h1_2026-11-29', now(), 'h1', '2026-11-29', 'full');

-- Użytkownik B nie widzi i nie może zmienić danych A
set request.jwt.claim.sub = '00000000-0000-0000-0000-00000000000b';
do $$ begin
  if (select count(*) from public.tasks) <> 0 then raise exception 'FAIL: B widzi zadania A'; end if;
  update public.tasks set title = 'przejęte' where id = 't1';
  if found then raise exception 'FAIL: B zmienił zadanie A'; end if;
end $$;
do $$ begin
  insert into public.tasks (user_id, id, updated_at, title, area) values ('00000000-0000-0000-0000-00000000000a', 'x', now(), 'podszyte', 'praca');
  raise exception 'FAIL: B wstawił wiersz jako A';
exception when insufficient_privilege then null; -- oczekiwane: naruszenie polityki RLS
end $$;
do $$ begin
  delete from public.tasks where id = 't1';
  raise exception 'FAIL: DELETE dozwolony';
exception when insufficient_privilege then null;
end $$;
-- B może mieć własne zadanie o tym samym id (klucz złożony z user_id)
insert into public.tasks (id, updated_at, title, area) values ('t1', now(), 'Zadanie B', 'dom');

-- anon nie ma dostępu
reset role;
set role anon;
do $$ begin
  perform 1 from public.tasks;
  raise exception 'FAIL: anon czyta tasks';
exception when insufficient_privilege then null;
end $$;

-- Ochrona przed nadpisaniem nowszej wersji starszą (konflikt dwóch urządzeń)
reset role;
set role authenticated;
set request.jwt.claim.sub = '00000000-0000-0000-0000-00000000000a';
update public.tasks set title = 'nowsza', updated_at = '2026-11-29T12:00:00Z' where id = 't1';
insert into public.tasks (id, updated_at, title, area) values ('t1', '2026-11-29T11:00:00Z', 'starsza', 'praca')
  on conflict (user_id, id) do update set title = excluded.title, updated_at = excluded.updated_at;
do $$ begin
  if (select title from public.tasks where id = 't1') <> 'nowsza' then raise exception 'FAIL: starsza zmiana nadpisała nowszą'; end if;
end $$;

-- server_seq rośnie z każdą zmianą
do $$ declare s1 bigint; s2 bigint; begin
  select server_seq into s1 from public.tasks where id = 't1';
  update public.tasks set title = 'jeszcze nowsza', updated_at = '2026-11-29T13:00:00Z' where id = 't1';
  select server_seq into s2 from public.tasks where id = 't1';
  if s2 <= s1 then raise exception 'FAIL: server_seq nie wzrósł'; end if;
end $$;

-- Ograniczenia danych
do $$ begin
  insert into public.days (id, date, updated_at, priorities) values ('2026-11-30', '2026-11-30', now(), '{a,b,c,d}');
  raise exception 'FAIL: 4 priorytety przyjęte';
exception when check_violation then null;
end $$;
do $$ begin
  insert into public.habit_logs (id, updated_at, habit_id, date, status) values ('inne', now(), 'h1', '2026-11-30', 'full');
  raise exception 'FAIL: niedeterministyczne id wpisu nawyku przyjęte';
exception when check_violation then null;
end $$;
do $$ begin
  insert into public.tasks (id, updated_at, title, area) values ('t9', now(), '', 'praca');
  raise exception 'FAIL: pusty tytuł przyjęty';
exception when check_violation then null;
end $$;
do $$ begin
  update public.tasks set id = 't2' where id = 't1';
  raise exception 'FAIL: zmiana id dozwolona';
exception when raise_exception then
  if sqlerrm like 'FAIL%' then raise; end if;
end $$;

-- Shugyō: kolumna daty startu na nawyku (migracja 20261130)
reset role;
set role authenticated;
set request.jwt.claim.sub = '00000000-0000-0000-0000-00000000000a';
insert into public.habits (id, updated_at, name, area, shugyo_start) values ('hs', now(), 'Czytanie', 'rozwoj', '2026-11-30');
do $$ begin
  if (select shugyo_start from public.habits where id = 'hs') <> date '2026-11-30' then raise exception 'FAIL: shugyo_start nie zapisany'; end if;
end $$;

-- Każda tabela ma włączone i wymuszone RLS
reset role;
do $$ begin
  if exists (select 1 from pg_class c join pg_namespace n on n.oid = c.relnamespace
             where n.nspname = 'public' and c.relkind = 'r' and (not c.relrowsecurity or not c.relforcerowsecurity)) then
    raise exception 'FAIL: tabela bez RLS';
  end if;
end $$;
\echo 'DB TESTS PASSED'
