import { useLiveQuery } from 'dexie-react-hooks';
import { useState, type FormEvent } from 'react';
import { addGoal, deleteGoal, MAX_GOALS, updateGoal } from '../data/goals';
import { addTask } from '../data/tasks';
import { getDb } from '../db/local';
import { ValidationError } from '../db/repo';
import { localDate, shiftDate } from '../domain/dates';
import { WEEKDAY_SHORT } from '../domain/daily';
import type { Goal } from '../domain/schema';
import { IMPROVEMENT_PROJECT, isoWeekNumber, quarterOf, scoreFor, weekStart, weekSummary } from '../domain/week';
import { Button, Icon, inputClass, labelClass } from '../ui/controls';
import { ICONS } from '../ui/icons';
import { Segmented } from '../ui/Segmented';

const shortDate = new Intl.DateTimeFormat('pl-PL', { day: 'numeric', month: 'short', timeZone: 'Europe/Warsaw' });
const fmt = (d: string) => shortDate.format(new Date(`${d}T12:00:00Z`));
const barColor = (s: number) => (s >= 80 ? 'var(--ok)' : s >= 50 ? 'var(--accent)' : 'var(--danger)');

function Stat({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <div className="rounded-xl bg-surface-2 px-3 py-3">
      <p className="text-2xl font-extrabold tabular-nums">{value}</p>
      <p className="text-sm font-semibold text-muted">{label}</p>
      {sub && <p className="text-sm text-muted">{sub}</p>}
    </div>
  );
}

function History30({ points }: { points: { date: string; score: number | null }[] }) {
  const valid = points.filter((p) => p.score !== null);
  const avg = valid.length ? Math.round(valid.reduce((s, p) => s + p.score!, 0) / valid.length) : null;
  return (
    <section className="card p-5" aria-label="Wyniki z 30 dni">
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="text-lg font-bold">Ostatnie 30 dni</h2>
        <p className="text-[0.9375rem] text-muted">średnio <strong className="text-fg">{avg ?? '—'}</strong></p>
      </div>
      <div className="mt-4 flex h-32 items-end gap-[3px]" role="img" aria-label={`Wykres Daily Score z 30 dni, średnio ${avg ?? 'brak danych'}, dni z wynikiem: ${valid.length}`}>
        {points.map((p) => (
          <div key={p.date} className="flex h-full flex-1 items-end rounded-t-[3px] bg-surface-2" title={`${fmt(p.date)}: ${p.score ?? 'brak'}`}>
            {p.score !== null && <div className="w-full rounded-t-[3px]" style={{ height: `${Math.max(4, p.score)}%`, background: barColor(p.score) }} />}
          </div>
        ))}
      </div>
      <div className="mt-1 flex justify-between text-sm text-muted">
        <span>{fmt(points[0]!.date)}</span>
        <span>dziś</span>
      </div>
    </section>
  );
}

function GoalItem({ goal }: { goal: Goal }) {
  const [confirm, setConfirm] = useState(false);
  return (
    <li className="rounded-xl bg-surface-2 p-4">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className={`break-words text-[1.0625rem] font-semibold ${goal.status !== 'active' ? 'text-muted line-through' : ''}`}>{goal.title}</p>
          {goal.metric && <p className="text-sm text-muted">Miara: {goal.metric}</p>}
        </div>
        <span className="shrink-0 text-xl font-extrabold tabular-nums">{goal.progress}%</span>
      </div>
      {goal.status === 'active' && (
        <>
          <label className="sr-only" htmlFor={`goal-${goal.id}`}>Postęp celu: {goal.title}</label>
          <input
            id={`goal-${goal.id}`}
            type="range"
            min={0}
            max={100}
            step={5}
            defaultValue={goal.progress}
            onPointerUp={(e) => void updateGoal(goal, { progress: Number(e.currentTarget.value) })}
            onKeyUp={(e) => void updateGoal(goal, { progress: Number(e.currentTarget.value) })}
            className="mt-3 w-full accent-[var(--accent)]"
          />
        </>
      )}
      <div className="mt-2 flex flex-wrap justify-end gap-1">
        {goal.status === 'active' ? (
          <>
            <Button variant="ghost" onClick={() => void updateGoal(goal, { status: 'done', progress: 100 })}>Osiągnięty</Button>
            <Button variant="ghost" onClick={() => void updateGoal(goal, { status: 'dropped' })}>Porzuć</Button>
          </>
        ) : (
          <Button variant="ghost" onClick={() => void updateGoal(goal, { status: 'active' })}>Przywróć</Button>
        )}
        {confirm ? (
          <>
            <Button variant="danger" onClick={() => void deleteGoal(goal.id)}>Usuń cel</Button>
            <Button variant="ghost" onClick={() => setConfirm(false)}>Anuluj</Button>
          </>
        ) : (
          <Button variant="ghost" aria-label={`Usuń cel: ${goal.title}`} onClick={() => setConfirm(true)}>
            <Icon d={ICONS.trash} className="h-5 w-5" />
          </Button>
        )}
      </div>
    </li>
  );
}

function Goals({ quarter, goals }: { quarter: string; goals: Goal[] }) {
  const [title, setTitle] = useState('');
  const [metric, setMetric] = useState('');
  const [error, setError] = useState<string | null>(null);
  const active = goals.filter((g) => g.status === 'active');

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    try {
      const g = await addGoal(quarter, title, metric.trim() || null);
      if (!g) setError(`Maksymalnie ${MAX_GOALS} aktywne cele w kwartale.`);
      else {
        setTitle('');
        setMetric('');
      }
    } catch (err) {
      setError(err instanceof ValidationError ? 'Wpisz nazwę celu.' : 'Nie udało się zapisać celu.');
    }
  }

  return (
    <section className="card p-5" aria-label="Cele kwartalne">
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="text-lg font-bold">Cele kwartalne</h2>
        <span className="text-[0.9375rem] font-semibold text-muted">{quarter.replace('-', ' · ')} · {active.length}/{MAX_GOALS}</span>
      </div>
      {goals.length === 0 && <p className="mt-2 text-[0.9375rem] text-muted">Maksymalnie 3 cele na kwartał. Mniej celów, więcej skupienia.</p>}
      <ul className="mt-3 grid gap-3">
        {goals.map((g) => <GoalItem key={g.id} goal={g} />)}
      </ul>
      {active.length < MAX_GOALS && (
        <form onSubmit={(e) => void submit(e)} className="mt-4 grid gap-2" aria-label="Formularz dodawania celu">
          <label className={labelClass} htmlFor="goal-title">Nowy cel</label>
          <input id="goal-title" className={inputClass} placeholder="np. Uruchomić ofertę PFG" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={200} />
          <label className={labelClass} htmlFor="goal-metric">Jak zmierzę? (opcjonalnie)</label>
          <input id="goal-metric" className={inputClass} placeholder="np. 5 klientów" value={metric} onChange={(e) => setMetric(e.target.value)} maxLength={200} />
          <Button type="submit" variant="primary" className="mt-1">
            <Icon d={ICONS.plus} className="h-5 w-5" />
            Dodaj cel
          </Button>
        </form>
      )}
      {error && <p role="alert" className="mt-2 rounded-lg bg-danger-soft px-3 py-2 text-[0.9375rem] font-medium text-danger">{error}</p>}
    </section>
  );
}

function Improvement({ nextMonday, current, planned }: { nextMonday: string; current: string | null; planned: string | null }) {
  const [text, setText] = useState('');
  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!text.trim()) return;
    await addTask({ title: text, area: 'rozwoj', planned_for: nextMonday, estimate_min: null, project: IMPROVEMENT_PROJECT });
    setText('');
  }
  return (
    <section className="card p-5" aria-label="Usprawnienie">
      <h2 className="text-lg font-bold">Jedno usprawnienie</h2>
      {current && (
        <p className="mt-2 rounded-lg bg-accent-soft px-3 py-2 text-[0.9375rem]">
          <span className="font-semibold">W tym tygodniu:</span> {current}
        </p>
      )}
      {planned ? (
        <p className="mt-2 text-[0.9375rem]">
          <span className="font-semibold">Na kolejny tydzień:</span> {planned}
        </p>
      ) : (
        <form onSubmit={(e) => void submit(e)} className="mt-3 grid gap-2">
          <label className={labelClass} htmlFor="improvement">Co zmienię w kolejnym tygodniu?</label>
          <input id="improvement" className={inputClass} placeholder="np. Telefon poza sypialnią" value={text} onChange={(e) => setText(e.target.value)} maxLength={500} />
          <p className="text-sm text-muted">Trafi do zadań na poniedziałek {fmt(nextMonday)}.</p>
          <Button type="submit" variant="primary">Zapisz usprawnienie</Button>
        </form>
      )}
    </section>
  );
}

export function WeekPage() {
  const today = localDate();
  const [offset, setOffset] = useState<0 | -1>(0);
  const db = getDb();
  const data = useLiveQuery(async () => {
    const from = shiftDate(today, -45);
    const [days, tasks, habits, logs, goals] = await Promise.all([
      db.days.where('id').between(from, today, true, true).toArray(),
      db.tasks.filter((t) => t.deleted_at === null).toArray(),
      db.habits.filter((h) => h.deleted_at === null).toArray(),
      db.habit_logs.where('date').between(from, today, true, true).filter((l) => l.deleted_at === null).toArray(),
      db.goals.filter((g) => g.deleted_at === null).toArray(),
    ]);
    return { days, tasks, habits, logs, goals };
  }, [today]);

  if (!data) return <p className="px-1 text-base text-muted">Wczytywanie…</p>;

  const monday = shiftDate(weekStart(today), offset * 7);
  const s = weekSummary(monday, today, data);
  const quarter = quarterOf(today);
  const goals = data.goals.filter((g) => g.quarter === quarter).sort((a, b) => a.id.localeCompare(b.id));
  const history = Array.from({ length: 30 }, (_, i) => {
    const date = shiftDate(today, i - 29);
    return { date, score: scoreFor(date, data) };
  });
  const thisMonday = weekStart(today);
  const nextMonday = shiftDate(thisMonday, 7);
  const improvement = (from: string) =>
    data.tasks.find((t) => t.project === IMPROVEMENT_PROJECT && t.planned_for !== null && t.planned_for >= from && t.planned_for < shiftDate(from, 7))?.title ?? null;
  const pct = (a: number, b: number) => (b ? `${Math.round((a / b) * 100)}%` : '—');

  return (
    <div className="grid gap-5">
      <header className="px-1">
        <p className="text-base font-semibold text-muted">Tydzień {isoWeekNumber(monday)} · {fmt(monday)} – {fmt(shiftDate(monday, 6))}</p>
        <h1 className="text-3xl font-extrabold tracking-tight">Tydzień</h1>
      </header>

      <Segmented name="week" legend="Który tydzień" value={offset} options={[[0, 'Ten tydzień'], [-1, 'Poprzedni']] as const} onChange={setOffset} />

      <section className="card p-5" aria-label="Wyniki tygodnia">
        <h2 className="text-lg font-bold">Wyniki tygodnia</h2>
        <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
          <Stat label="Średni wynik" value={s.avgScore === null ? '—' : String(s.avgScore)} />
          <Stat label="Nawyki" value={pct(s.habitsDone, s.habitsDue)} sub={`${s.habitsDone} z ${s.habitsDue}`} />
          <Stat label="Priorytety" value={pct(s.prioritiesDone, s.prioritiesTotal)} sub={`${s.prioritiesDone} z ${s.prioritiesTotal}`} />
          <Stat label="Działania 1%" value={String(s.onePercentDone)} sub={`zamknięte dni: ${s.closedDays}`} />
        </div>
        <ol className="mt-4 grid grid-cols-7 gap-1.5" aria-label="Wynik każdego dnia">
          {s.scores.map((d, i) => (
            <li key={d.date} className="grid justify-items-center gap-1">
              <span
                className="grid h-11 w-full place-items-center rounded-lg text-[0.9375rem] font-bold tabular-nums"
                style={d.score !== null ? { background: barColor(d.score), color: 'var(--surface)' } : { background: 'var(--surface-2)', color: 'var(--muted)' }}
              >
                {d.mode === 'recovery' ? 'R' : d.score ?? '–'}
              </span>
              <span className="text-sm font-semibold text-muted">{WEEKDAY_SHORT[i]}</span>
            </li>
          ))}
        </ol>
        <p className="mt-2 text-sm text-muted">R = dzień regeneracji. Zadań zrobionych w tygodniu: {s.tasksDone}.</p>
      </section>

      <History30 points={history} />
      <Goals quarter={quarter} goals={goals} />
      <Improvement nextMonday={nextMonday} current={improvement(thisMonday)} planned={improvement(nextMonday)} />
    </div>
  );
}
