import { useLiveQuery } from 'dexie-react-hooks';
import { useState, type FormEvent } from 'react';
import { Link } from 'react-router';
import { closeDay, MAX_PRIORITIES, reopenDay, setHabitStatus, togglePriority, updateDay } from '../data/daily';
import { addTask, setTaskDone } from '../data/tasks';
import { useProfile } from '../data/profile';
import { createdDateFromId, habitMissedThree, planCheck, type Bucket } from '../domain/plan';
import { getDb } from '../db/local';
import {
  dailyScore,
  emptyDay,
  formatMinutes,
  habitStreak,
  isHabitDue,
  MODE_HINTS,
  MODE_LABELS,
  STATUS_LABELS,
  type DayMode,
  type HabitStatus,
} from '../domain/daily';
import { localDate, shiftDate } from '../domain/dates';
import type { Day, Habit, HabitLog, Task } from '../domain/schema';
import { Button, Icon, inputClass, labelClass } from '../ui/controls';
import { ICONS } from '../ui/icons';
import { Segmented } from '../ui/Segmented';
import { ShugyoPanel } from '../ui/ShugyoPanel';
import { activeShugyo } from '../domain/shugyo';
import { ScoreRing } from './today/ScoreRing';
import { useDayCalendar } from '../data/calendar';
import { CalendarCard } from '../ui/CalendarCard';

const dayFormat = new Intl.DateTimeFormat('pl-PL', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'Europe/Warsaw' });
const MODES: [DayMode, string][] = [
  ['normal', MODE_LABELS.normal],
  ['limited', MODE_LABELS.limited],
  ['recovery', MODE_LABELS.recovery],
];

function Card({ title, step, children, aside }: { title: string; step?: string; children: React.ReactNode; aside?: React.ReactNode }) {
  return (
    <section className="card p-5" aria-label={title}>
      <div className="flex items-center justify-between gap-3">
        <h2 className="flex items-center gap-2 text-lg font-bold">
          {step && <span aria-hidden className="grid h-7 w-7 place-items-center rounded-full bg-accent-soft text-sm font-extrabold text-accent">{step}</span>}
          {title}
        </h2>
        {aside}
      </div>
      <div className="mt-4">{children}</div>
    </section>
  );
}

function RoundCheck({ checked, label, onChange }: { checked: boolean; label: string; onChange: (v: boolean) => void }) {
  return (
    <span className="relative grid h-7 w-7 shrink-0 place-items-center">
      <input
        type="checkbox"
        aria-label={label}
        className="peer h-7 w-7 cursor-pointer appearance-none rounded-full border-2 border-muted bg-surface transition checked:border-ok checked:bg-ok"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
      />
      <Icon d={ICONS.check} className="pointer-events-none absolute h-4 w-4 text-surface opacity-0 peer-checked:opacity-100" />
    </span>
  );
}

function Priorities({ today, day, tasks }: { today: string; day: Day; tasks: Task[] }) {
  const [title, setTitle] = useState('');
  const [note, setNote] = useState<string | null>(null);
  const byId = new Map(tasks.map((t) => [t.id, t]));
  const chosen = day.priorities.map((id) => byId.get(id)).filter((t): t is Task => !!t && t.deleted_at === null);
  const candidates = tasks.filter(
    (t) => t.status === 'open' && !day.priorities.includes(t.id) && (t.planned_for === null || t.planned_for <= today),
  );
  const full = chosen.length >= MAX_PRIORITIES;

  async function add(e: FormEvent) {
    e.preventDefault();
    if (!title.trim()) return;
    const task = await addTask({ title, area: 'inne', planned_for: today, estimate_min: null });
    await togglePriority(today, task.id);
    setTitle('');
  }

  async function pick(id: string) {
    const ok = await togglePriority(today, id);
    setNote(ok ? null : `Maksymalnie ${MAX_PRIORITIES} priorytety. Najpierw usuń jeden.`);
  }

  return (
    <Card title="3 priorytety" step="1" aside={<span className="text-base font-bold tabular-nums text-muted">{chosen.filter((t) => t.status === 'done').length}/{chosen.length || 0}</span>}>
      {chosen.length === 0 && <p className="text-[0.9375rem] text-muted">Wybierz do 3 rzeczy, które sprawią, że dzień będzie udany.</p>}
      <ul className="grid gap-2">
        {chosen.map((t, i) => (
          <li key={t.id} className="flex items-center gap-3 rounded-xl bg-surface-2 px-3 py-3">
            <span aria-hidden className="w-5 text-center text-lg font-extrabold text-accent">{i + 1}</span>
            <RoundCheck checked={t.status === 'done'} label={`Zrobione: ${t.title}`} onChange={(v) => void setTaskDone(t, v)} />
            <span className={`min-w-0 flex-1 break-words text-[1.0625rem] font-semibold ${t.status === 'done' ? 'text-muted line-through' : ''}`}>{t.title}</span>
            <button
              type="button"
              aria-label={`Usuń z priorytetów: ${t.title}`}
              onClick={() => void togglePriority(today, t.id)}
              className="grid h-10 w-10 shrink-0 place-items-center rounded-lg text-muted hover:bg-surface hover:text-fg"
            >
              <Icon d="M6 6l12 12M18 6L6 18" className="h-5 w-5" />
            </button>
          </li>
        ))}
      </ul>

      {!full && (
        <form onSubmit={(e) => void add(e)} className="mt-3 flex gap-2">
          <label className="sr-only" htmlFor="new-priority">Nowy priorytet</label>
          <input id="new-priority" className={inputClass} placeholder="Dodaj nowy priorytet…" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={500} autoComplete="off" />
          <Button type="submit" variant="primary" aria-label="Dodaj priorytet" className="shrink-0 px-3">
            <Icon d={ICONS.plus} className="h-5 w-5" />
          </Button>
        </form>
      )}
      {note && <p role="alert" className="mt-2 text-[0.9375rem] font-medium text-danger">{note}</p>}

      {!full && candidates.length > 0 && (
        <details className="mt-3">
          <summary className="cursor-pointer rounded-lg py-2 text-[0.9375rem] font-semibold text-accent">Wybierz z zadań ({candidates.length})</summary>
          <ul className="mt-1 grid gap-1">
            {candidates.slice(0, 12).map((t) => (
              <li key={t.id}>
                <button type="button" onClick={() => void pick(t.id)} className="flex w-full items-center gap-3 rounded-lg px-2 py-2.5 text-left hover:bg-surface-2">
                  <Icon d={ICONS.plus} className="h-5 w-5 shrink-0 text-accent" />
                  <span className="min-w-0 flex-1 break-words text-base">{t.title}</span>
                  {t.planned_for && t.planned_for < today && <span className="text-sm font-semibold text-danger">zaległe</span>}
                </button>
              </li>
            ))}
          </ul>
        </details>
      )}
    </Card>
  );
}

function OnePercent({ today, day, recent }: { today: string; day: Day; recent: string[] }) {
  const [draft, setDraft] = useState<string | null>(null);
  const value = draft ?? day.one_percent ?? '';
  const commit = (text: string) => {
    setDraft(null);
    const clean = text.trim() || null;
    if (clean !== day.one_percent) void updateDay(today, { one_percent: clean, one_percent_done: clean ? day.one_percent_done : false });
  };
  return (
    <Card title="Działanie 1%" step="2">
      <p className="text-[0.9375rem] text-muted">Jedno małe działanie rozwojowe na dziś, np. 10 stron książki albo krok w projekcie.</p>
      <div className="mt-3 flex items-center gap-3">
        <RoundCheck
          checked={day.one_percent_done}
          label="Działanie 1% zrobione"
          onChange={(v) => value.trim() && void updateDay(today, { one_percent: value.trim(), one_percent_done: v })}
        />
        <label className="sr-only" htmlFor="one-percent">Działanie 1% na dziś</label>
        <input
          id="one-percent"
          className={`${inputClass} ${day.one_percent_done ? 'text-muted line-through' : ''}`}
          placeholder="Co dziś zrobisz o 1% lepiej?"
          value={value}
          maxLength={300}
          onChange={(e) => setDraft(e.target.value)}
          onBlur={(e) => commit(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && commit(e.currentTarget.value)}
        />
      </div>
      {!day.one_percent && recent.length > 0 && (
        <div className="mt-3 flex flex-wrap gap-2" aria-label="Ostatnie działania 1%">
          {recent.map((r) => (
            <button key={r} type="button" onClick={() => commit(r)} className="rounded-full border border-border px-3 py-1.5 text-sm font-medium hover:bg-surface-2">
              {r}
            </button>
          ))}
        </div>
      )}
    </Card>
  );
}

const STATUS_STYLE: Record<HabitStatus, string> = {
  full: 'bg-ok text-surface border-ok',
  minimal: 'bg-accent text-accent-fg border-accent',
  rest: 'bg-surface-2 text-fg border-muted',
  skipped: 'bg-danger-soft text-danger border-danger',
};

function Habits({ today, mode, habits, logs, streaks }: { today: string; mode: DayMode; habits: Habit[]; logs: Map<string, HabitStatus>; streaks: Map<string, number> }) {
  const done = habits.filter((h) => ['full', 'minimal'].includes(logs.get(h.id) ?? '')).length;
  return (
    <Card title="Nawyki" step="3" aside={habits.length > 0 && <span className="text-base font-bold tabular-nums text-muted">{done}/{habits.length}</span>}>
      {habits.length === 0 ? (
        <p className="text-[0.9375rem] text-muted">
          Brak nawyków na dziś. <Link to="/nawyki" className="font-semibold text-accent underline underline-offset-2">Dodaj pierwszy nawyk</Link>
        </p>
      ) : (
        <ul className="grid gap-3">
          {habits.map((h) => {
            const status = logs.get(h.id) ?? null;
            const version = mode === 'limited' ? h.min_version || h.full_version : h.full_version;
            const streak = streaks.get(h.id) ?? 0;
            const options: HabitStatus[] = ['full', 'minimal', 'rest', 'skipped'];
            return (
              <li key={h.id} className="rounded-xl bg-surface-2 p-3">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="break-words text-[1.0625rem] font-semibold">{h.name}</p>
                    {version && <p className="text-sm text-muted">{mode === 'limited' ? 'Minimum: ' : ''}{version}</p>}
                  </div>
                  <span className="shrink-0 rounded-full bg-surface px-2.5 py-1 text-sm font-bold" title="Seria">
                    Seria {streak}
                  </span>
                </div>
                <div role="group" aria-label={`Status nawyku: ${h.name}`} className="mt-3 grid grid-cols-2 gap-1.5 sm:grid-cols-4">
                  {options.map((s) => (
                    <button
                      key={s}
                      type="button"
                      aria-pressed={status === s}
                      onClick={() => void setHabitStatus(h.id, today, status === s ? null : s)}
                      className={`min-h-11 rounded-lg border px-1 text-sm font-semibold ${status === s ? STATUS_STYLE[s] : 'border-border bg-surface text-fg hover:bg-surface-2'}`}
                    >
                      {STATUS_LABELS[s]}
                    </button>
                  ))}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </Card>
  );
}

function BucketRow({ label, b }: { label: string; b: Bucket }) {
  const over = b.capacity !== null && b.planned > b.capacity;
  const pct = b.capacity ? Math.min(100, Math.round((b.planned / b.capacity) * 100)) : 0;
  return (
    <div>
      <div className="flex items-baseline justify-between gap-2 text-[0.9375rem]">
        <span className="font-semibold">{label}</span>
        <span className={`tabular-nums ${over ? 'font-bold text-danger' : 'text-muted'}`}>
          {formatMinutes(b.planned)}{b.capacity !== null && ` z ${formatMinutes(b.capacity)}`}
        </span>
      </div>
      {b.capacity !== null && (
        <div className="mt-1.5 h-2.5 overflow-hidden rounded-full bg-surface-2">
          <div className={`h-full rounded-full ${over ? 'bg-danger' : 'bg-accent'}`} style={{ width: `${over ? 100 : pct}%` }} />
        </div>
      )}
    </div>
  );
}

function PlanCard({ openCount, check, hasHours }: { openCount: number; check: ReturnType<typeof planCheck>; hasHours: boolean }) {
  return (
    <section className="card p-5" aria-label="Plan dnia">
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-lg font-bold">Plan dnia</h2>
        <Link to="/zadania" className="inline-flex min-h-11 items-center rounded-xl border border-border px-4 font-semibold hover:bg-surface-2">
          Zadania ({openCount})
        </Link>
      </div>
      <div className="mt-4 grid gap-3">
        {check.work && <BucketRow label="Praca" b={check.work} />}
        <BucketRow label={check.work ? 'Czas wolny' : 'Zaplanowane zadania'} b={check.free} />
      </div>
      {check.busy.work + check.busy.free > 0 && (
        <p className="mt-3 text-[0.9375rem] text-muted">Wydarzenia z kalendarza zajmują {formatMinutes(check.busy.work + check.busy.free)} i są już odjęte od dostępnego czasu.</p>
      )}
      {check.overloaded && (
        <p role="status" className="mt-3 rounded-lg bg-danger-soft px-3 py-2 text-[0.9375rem] font-medium text-danger">
          Plan jest większy niż dostępny czas (z buforem). Przenieś część zadań na jutro.
        </p>
      )}
      {!hasHours && (
        <p className="mt-3 text-[0.9375rem] text-muted">
          Ustaw godziny pracy i snu w <Link to="/ustawienia" className="font-semibold text-accent underline underline-offset-2">Ustawieniach</Link>, a sprawdzę, czy plan się mieści.
        </p>
      )}
    </section>
  );
}

function Warnings({ items }: { items: string[] }) {
  if (!items.length) return null;
  return (
    <section className="card border-danger/40 p-5" aria-label="Ostrzeżenia">
      <h2 className="text-lg font-bold">Warto spojrzeć</h2>
      <ul className="mt-3 grid gap-2">
        {items.map((t) => (
          <li key={t} className="flex gap-3 rounded-lg bg-danger-soft px-3 py-2.5 text-[0.9375rem] font-medium text-danger">
            <span aria-hidden>!</span>
            {t}
          </li>
        ))}
      </ul>
    </section>
  );
}

function CloseDay({ today, day, score }: { today: string; day: Day; score: number | null }) {
  const [energy, setEnergy] = useState<number | null>(day.energy);
  const [good, setGood] = useState(day.reflection_good ?? '');
  const [change, setChange] = useState(day.reflection_change ?? '');

  if (day.closed_at) {
    return (
      <Card title="Dzień zamknięty" step="4">
        <dl className="grid gap-2 text-base">
          <div className="flex gap-2"><dt className="font-semibold">Wynik:</dt><dd>{day.score ?? '—'}</dd></div>
          <div className="flex gap-2"><dt className="font-semibold">Energia:</dt><dd>{day.energy ? `${day.energy}/5` : '—'}</dd></div>
          {day.reflection_good && <div><dt className="font-semibold">Co zrobiłem dobrze</dt><dd className="text-muted">{day.reflection_good}</dd></div>}
          {day.reflection_change && <div><dt className="font-semibold">Co jutro inaczej</dt><dd className="text-muted">{day.reflection_change}</dd></div>}
        </dl>
        <Button variant="ghost" className="mt-3" onClick={() => void reopenDay(today)}>Otwórz dzień ponownie</Button>
      </Card>
    );
  }

  return (
    <Card title="Zamknięcie dnia" step="4">
      <form
        className="grid gap-3"
        onSubmit={(e) => {
          e.preventDefault();
          void closeDay(today, { energy, good, change, score });
        }}
      >
        <div>
          <p aria-hidden className={`${labelClass} mb-2`}>Energia dziś (1–5)</p>
          <Segmented name="energy" legend="Energia dziś (1–5)" value={energy} options={[1, 2, 3, 4, 5].map((n) => [n, String(n)] as const)} onChange={setEnergy} size="lg" />
        </div>
        <label className={labelClass} htmlFor="good">Co dziś zrobiłem dobrze?</label>
        <textarea id="good" rows={2} maxLength={2000} className={`${inputClass} py-3`} value={good} onChange={(e) => setGood(e.target.value)} />
        <label className={labelClass} htmlFor="change">Co jutro zrobię inaczej?</label>
        <textarea id="change" rows={2} maxLength={2000} className={`${inputClass} py-3`} value={change} onChange={(e) => setChange(e.target.value)} />
        <Button type="submit" variant="primary">Zamknij dzień{score !== null ? ` z wynikiem ${score}` : ''}</Button>
      </form>
    </Card>
  );
}

export function TodayPage() {
  const today = localDate();
  const db = getDb();
  const profile = useProfile();
  const cal = useDayCalendar(today);
  const data = useLiveQuery(async () => {
    const [day, tasks, habits, logs, pastDays] = await Promise.all([
      db.days.get(today),
      db.tasks.filter((t) => t.deleted_at === null).toArray(),
      db.habits.filter((h) => h.deleted_at === null).toArray(),
      db.habit_logs.where('date').between(shiftDate(today, -400), today, true, true).filter((l) => l.deleted_at === null).toArray(),
      db.days.where('id').between(shiftDate(today, -400), today, true, false).toArray(),
    ]);
    return { day, tasks, habits, logs, pastDays };
  }, [today]);

  if (!data || !profile) return <p className="px-1 text-base text-muted">Wczytywanie…</p>;

  const day: Day = data.day && data.day.deleted_at === null ? data.day : { ...emptyDay(today), updated_at: '', deleted_at: null };
  const dueHabits = data.habits.filter((h) => isHabitDue(h, today)).sort((a, b) => a.sort_order - b.sort_order);
  const todayLogs = data.logs.filter((l) => l.date === today);
  const logsToday = new Map(todayLogs.map((l) => [l.habit_id, l.status]));
  const logsByHabit = new Map<string, Map<string, HabitLog['status']>>();
  for (const l of data.logs) {
    if (!logsByHabit.has(l.habit_id)) logsByHabit.set(l.habit_id, new Map());
    logsByHabit.get(l.habit_id)!.set(l.date, l.status);
  }
  const recoveryDays = new Set(data.pastDays.filter((d) => d.mode === 'recovery' && d.deleted_at === null).map((d) => d.date));
  if (day.mode === 'recovery') recoveryDays.add(today);
  const streaks = new Map(dueHabits.map((h) => [h.id, habitStreak(h, logsByHabit.get(h.id) ?? new Map(), today, recoveryDays)]));
  const recent = [...new Set(data.pastDays.filter((d) => d.one_percent).sort((a, b) => (a.date < b.date ? 1 : -1)).map((d) => d.one_percent!))].slice(0, 4);

  const parts = dailyScore({ day, priorityTasks: data.tasks, habits: dueHabits, logs: todayLogs });
  const todayTasks = data.tasks.filter((t) => t.planned_for === today || (t.status === 'open' && t.planned_for !== null && t.planned_for < today));
  const openToday = todayTasks.filter((t) => t.status === 'open');
  const check = planCheck(profile, todayTasks, today, cal.events);
  const hasHours = !!(profile.sleep_start && profile.sleep_end);
  const warnings: string[] = [];
  if (check.overloaded) warnings.push('Dzisiejszy plan przekracza dostępny czas.');
  for (const t of data.tasks.filter((t) => t.status === 'open' && t.postpone_count >= 3))
    warnings.push(`„${t.title}” przeniesione już ${t.postpone_count} razy. Zrób je, podziel albo usuń.`);
  for (const h of data.habits) {
    const first = createdDateFromId(h.id, (d) => localDate(d)) ?? shiftDate(today, -60);
    if (habitMissedThree(h, logsByHabit.get(h.id) ?? new Map(), today, recoveryDays, first))
      warnings.push(`Nawyk „${h.name}” pominięty 3 razy z rzędu. Wróć choćby wersją minimum.`);
  }
  const shugyo = activeShugyo(data.habits);
  const scoreLabel =
    day.mode === 'recovery'
      ? 'Dzień regeneracji – bez wyniku'
      : parts.score === null
        ? 'Wybierz priorytety, nawyki lub działanie 1%'
        : parts.score >= 80
          ? 'Świetny dzień'
          : parts.score >= 50
            ? 'Dobrze idzie'
            : 'Każdy krok się liczy';

  return (
    <div className="grid gap-5">
      <header className="px-1">
        <p className="text-base font-semibold text-muted first-letter:uppercase">{dayFormat.format(new Date(`${today}T12:00:00Z`))}</p>
        <h1 className="text-3xl font-extrabold tracking-tight">Dziś</h1>
      </header>

      <section className="card grid gap-5 p-5 sm:grid-cols-2 sm:items-center" aria-label="Podsumowanie dnia">
        <ScoreRing score={parts.score} label={scoreLabel} />
        <div className="grid grid-cols-3 gap-2 text-center">
          {[
            ['Priorytety', parts.priorities],
            ['Nawyki', parts.habits],
            ['1%', parts.onePercent],
          ].map(([label, v]) => (
            <div key={label as string} className="rounded-xl bg-surface-2 px-2 py-3">
              <p className="text-xl font-extrabold tabular-nums">{v === null ? '—' : `${Math.round((v as number) * 100)}%`}</p>
              <p className="text-sm font-semibold text-muted">{label}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="card p-5" aria-label="Tryb dnia">
        <h2 className="mb-3 text-lg font-bold">Tryb dnia</h2>
        <Segmented name="mode" legend="Tryb dnia" value={day.mode} options={MODES} onChange={(m) => void updateDay(today, { mode: m })} />
        <p className="mt-2 text-[0.9375rem] text-muted">{MODE_HINTS[day.mode]}</p>
      </section>

      {shugyo && <ShugyoPanel habit={shugyo} logs={logsByHabit.get(shugyo.id) ?? new Map()} today={today} />}
      <Warnings items={warnings} />
      <Priorities today={today} day={day} tasks={data.tasks} />
      <OnePercent today={today} day={day} recent={recent} />
      <Habits today={today} mode={day.mode} habits={dueHabits} logs={logsToday} streaks={streaks} />

      {cal.configured && <CalendarCard day={cal.day} events={cal.events} loading={cal.loading} error={cal.error} onRefresh={() => void cal.refresh()} />}
      <PlanCard openCount={openToday.length} check={check} hasHours={hasHours} />

      <CloseDay key={`${today}-${day.closed_at ?? 'open'}`} today={today} day={day} score={parts.score} />
    </div>
  );
}
