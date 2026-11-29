-- Life OS · Daily 1% Lite — schemat początkowy
-- Zasady:
--  * każdy wiersz należy do jednego użytkownika (user_id = auth.uid()), dostęp tylko przez RLS;
--  * klucz główny (user_id, id) — id generowane na urządzeniu (offline-first);
--  * brak twardego usuwania przez API: usuwanie = deleted_at (synchronizuje się jak zwykła zmiana);
--  * server_seq: rosnący numer nadawany przez serwer = kursor synchronizacji;
--  * konflikt: starsza zmiana (updated_at) nie nadpisuje nowszej (trigger zwraca NULL).

create sequence if not exists public.sync_seq;

create or replace function public.lifeos_sync_guard()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'UPDATE' then
    if new.user_id is distinct from old.user_id or new.id is distinct from old.id then
      raise exception 'Zmiana identyfikatora lub właściciela jest niedozwolona';
    end if;
    if new.updated_at < old.updated_at then
      return null; -- starsza wersja: pomiń, klient pobierze nowszą przy synchronizacji
    end if;
  end if;
  new.server_seq := nextval('public.sync_seq');
  return new;
end;
$$;

-- Wspólne kolumny (powtarzane jawnie, by migracja była czytelna)
-- user_id, id, updated_at, deleted_at, server_seq

create table public.profiles (
  user_id     uuid not null default auth.uid() references auth.users(id) on delete cascade,
  id          text not null check (id = 'profile'),
  updated_at  timestamptz not null,
  deleted_at  timestamptz,
  server_seq  bigint not null default nextval('public.sync_seq'),
  work_start  time,
  work_end    time,
  sleep_start time,
  sleep_end   time,
  buffer_pct  smallint not null default 20 check (buffer_pct between 0 and 50),
  morning_time time,
  evening_time time,
  weekly_review_dow smallint not null default 7 check (weekly_review_dow between 1 and 7),
  primary key (user_id, id)
);

create table public.goals (
  user_id     uuid not null default auth.uid() references auth.users(id) on delete cascade,
  id          text not null check (length(id) between 1 and 64),
  updated_at  timestamptz not null,
  deleted_at  timestamptz,
  server_seq  bigint not null default nextval('public.sync_seq'),
  title       text not null check (length(title) between 1 and 200),
  metric      text check (length(metric) <= 200),
  quarter     text not null check (quarter ~ '^[0-9]{4}-Q[1-4]$'),
  status      text not null default 'active' check (status in ('active', 'done', 'dropped')),
  progress    smallint not null default 0 check (progress between 0 and 100),
  primary key (user_id, id)
);

create table public.tasks (
  user_id        uuid not null default auth.uid() references auth.users(id) on delete cascade,
  id             text not null check (length(id) between 1 and 64),
  updated_at     timestamptz not null,
  deleted_at     timestamptz,
  server_seq     bigint not null default nextval('public.sync_seq'),
  title          text not null check (length(title) between 1 and 500),
  notes          text check (length(notes) <= 5000),
  area           text not null check (area in ('praca', 'biznes', 'pilka', 'rodzina', 'zdrowie', 'rozwoj', 'dom', 'finanse', 'inne')),
  project        text check (length(project) <= 100),
  due_date       date,
  planned_for    date,
  estimate_min   integer check (estimate_min between 0 and 1440),
  status         text not null default 'open' check (status in ('open', 'done', 'cancelled')),
  done_at        timestamptz,
  postpone_count integer not null default 0 check (postpone_count >= 0),
  goal_id        text check (length(goal_id) <= 64),
  primary key (user_id, id)
);

create table public.habits (
  user_id      uuid not null default auth.uid() references auth.users(id) on delete cascade,
  id           text not null check (length(id) between 1 and 64),
  updated_at   timestamptz not null,
  deleted_at   timestamptz,
  server_seq   bigint not null default nextval('public.sync_seq'),
  name         text not null check (length(name) between 1 and 200),
  area         text not null check (area in ('praca', 'biznes', 'pilka', 'rodzina', 'zdrowie', 'rozwoj', 'dom', 'finanse', 'inne')),
  full_version text check (length(full_version) <= 300),
  min_version  text check (length(min_version) <= 300),
  days_mask    smallint not null default 127 check (days_mask between 1 and 127), -- bit 0 = poniedziałek ... bit 6 = niedziela
  goal_id      text check (length(goal_id) <= 64),
  sort_order   integer not null default 0,
  primary key (user_id, id)
);

create table public.habit_logs (
  user_id    uuid not null default auth.uid() references auth.users(id) on delete cascade,
  id         text not null,
  updated_at timestamptz not null,
  deleted_at timestamptz,
  server_seq bigint not null default nextval('public.sync_seq'),
  habit_id   text not null check (length(habit_id) between 1 and 64),
  date       date not null,
  status     text not null check (status in ('full', 'minimal', 'rest', 'skipped')),
  primary key (user_id, id),
  -- deterministyczne id: ten sam nawyk i dzień z dwóch urządzeń = ten sam wiersz (brak duplikatów)
  check (id = habit_id || '_' || to_char(date, 'YYYY-MM-DD'))
);

create table public.days (
  user_id           uuid not null default auth.uid() references auth.users(id) on delete cascade,
  id                text not null,
  updated_at        timestamptz not null,
  deleted_at        timestamptz,
  server_seq        bigint not null default nextval('public.sync_seq'),
  date              date not null,
  mode              text not null default 'normal' check (mode in ('normal', 'limited', 'recovery')),
  priorities        text[] not null default '{}' check (cardinality(priorities) <= 3),
  one_percent       text check (length(one_percent) <= 300),
  one_percent_done  boolean not null default false,
  energy            smallint check (energy between 1 and 5),
  reflection_good   text check (length(reflection_good) <= 2000),
  reflection_change text check (length(reflection_change) <= 2000),
  closed_at         timestamptz,
  score             smallint check (score between 0 and 100),
  primary key (user_id, id),
  check (id = to_char(date, 'YYYY-MM-DD'))
);

-- Triggery synchronizacji, indeksy kursora, RLS i uprawnienia — identycznie dla każdej tabeli
do $$
declare
  t text;
begin
  foreach t in array array['profiles', 'goals', 'tasks', 'habits', 'habit_logs', 'days'] loop
    execute format('create trigger %I before insert or update on public.%I for each row execute function public.lifeos_sync_guard()', t || '_sync_guard', t);
    execute format('create index %I on public.%I (user_id, server_seq)', t || '_user_seq_idx', t);
    execute format('alter table public.%I enable row level security', t);
    execute format('alter table public.%I force row level security', t);
    execute format('create policy %I on public.%I for select to authenticated using (user_id = (select auth.uid()))', t || '_select_own', t);
    execute format('create policy %I on public.%I for insert to authenticated with check (user_id = (select auth.uid()))', t || '_insert_own', t);
    execute format('create policy %I on public.%I for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()))', t || '_update_own', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant select, insert, update on public.%I to authenticated', t);
  end loop;
end;
$$;

revoke all on sequence public.sync_seq from anon;
grant usage on sequence public.sync_seq to authenticated;
revoke all on function public.lifeos_sync_guard() from public, anon, authenticated;

create index tasks_planned_idx on public.tasks (user_id, planned_for) where deleted_at is null;
create index habit_logs_date_idx on public.habit_logs (user_id, date);
