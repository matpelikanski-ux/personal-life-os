import { useLiveQuery } from 'dexie-react-hooks';
import { useId, useState, type FormEvent } from 'react';
import { addTask, deleteTask, postponeTask, setTaskDone } from '../data/tasks';
import { getDb } from '../db/local';
import { ValidationError } from '../db/repo';
import { localDate, shiftDate } from '../domain/dates';
import { AREA_LABELS, AREAS, type Area, type Task } from '../domain/schema';
import { Button, Icon, inputClass } from '../ui/controls';
import { ImportPanel } from './ImportPanel';
import { ICONS } from '../ui/icons';
import { addEvent, getClientId } from '../lib/gcal';

type When = 'today' | 'tomorrow' | 'none';

const AREA_DOT: Record<Area, string> = {
  praca: 'bg-blue-500',
  biznes: 'bg-violet-500',
  pilka: 'bg-emerald-500',
  rodzina: 'bg-pink-500',
  zdrowie: 'bg-red-500',
  rozwoj: 'bg-amber-500',
  dom: 'bg-teal-500',
  finanse: 'bg-lime-600',
  inne: 'bg-slate-400',
};

const dayFormat = new Intl.DateTimeFormat('pl-PL', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'Europe/Warsaw' });

function ToCalendar({ task, today, onClose }: { task: Task; today: string; onClose: () => void }) {
  const [date, setDate] = useState(task.planned_for && task.planned_for >= today ? task.planned_for : task.due_date && task.due_date >= today ? task.due_date : today);
  const [time, setTime] = useState('09:00');
  const [minutes, setMinutes] = useState(String(task.estimate_min || 30));
  const [state, setState] = useState<{ busy: boolean; msg: string | null; ok: boolean }>({ busy: false, msg: null, ok: false });
  const p = `cal-${task.id}`;

  async function submit(e: FormEvent) {
    e.preventDefault();
    const m = Number(minutes);
    if (!/^\d{2}:\d{2}$/.test(time) || !Number.isInteger(m) || m < 5 || m > 1440) {
      setState({ busy: false, ok: false, msg: 'Podaj godzinę i czas trwania (5–1440 min).' });
      return;
    }
    setState({ busy: true, ok: false, msg: null });
    try {
      await addEvent(task.title, date, time, m);
      setState({ busy: false, ok: true, msg: 'Dodano do Kalendarza Google.' });
    } catch (err) {
      setState({ busy: false, ok: false, msg: err instanceof Error ? err.message : 'Nie udało się dodać.' });
    }
  }

  return (
    <form onSubmit={(e) => void submit(e)} className="mt-1 grid basis-full gap-2 rounded-xl bg-surface-2 p-3" aria-label={`Do kalendarza: ${task.title}`}>
      <div className="grid grid-cols-3 gap-2">
        <div className="grid gap-1">
          <label className="text-sm font-semibold" htmlFor={`${p}-d`}>Dzień</label>
          <input id={`${p}-d`} type="date" className={inputClass} value={date} min={today} onChange={(e) => setDate(e.target.value || today)} />
        </div>
        <div className="grid gap-1">
          <label className="text-sm font-semibold" htmlFor={`${p}-t`}>Godzina</label>
          <input id={`${p}-t`} type="time" className={inputClass} value={time} onChange={(e) => setTime(e.target.value)} />
        </div>
        <div className="grid gap-1">
          <label className="text-sm font-semibold" htmlFor={`${p}-m`}>Czas (min)</label>
          <input id={`${p}-m`} inputMode="numeric" className={inputClass} value={minutes} onChange={(e) => setMinutes(e.target.value)} />
        </div>
      </div>
      {state.msg && <p role={state.ok ? 'status' : 'alert'} className={`rounded-lg px-3 py-2 text-[0.9375rem] font-medium ${state.ok ? 'bg-ok-soft text-ok' : 'bg-danger-soft text-danger'}`}>{state.msg}</p>}
      <div className="grid grid-cols-2 gap-2">
        {state.ok ? <span /> : <Button type="submit" variant="primary" disabled={state.busy}>{state.busy ? 'Dodaję…' : 'Dodaj do kalendarza'}</Button>}
        <Button onClick={onClose}>{state.ok ? 'Zamknij' : 'Anuluj'}</Button>
      </div>
    </form>
  );
}

function TaskItem({ task, today }: { task: Task; today: string }) {
  const [confirm, setConfirm] = useState(false);
  const [toCal, setToCal] = useState(false);
  const calendarOn = !!getClientId();
  const done = task.status === 'done';
  const checkboxId = useId();
  return (
    <li className="flex flex-wrap items-center gap-3 px-4 py-3.5">
      <span className="relative grid h-7 w-7 shrink-0 place-items-center">
        <input
          id={checkboxId}
          type="checkbox"
          className="peer h-7 w-7 cursor-pointer appearance-none rounded-full border-2 border-muted bg-surface transition checked:border-ok checked:bg-ok"
          checked={done}
          onChange={(e) => void setTaskDone(task, e.target.checked)}
        />
        <Icon d={ICONS.check} className="pointer-events-none absolute h-4 w-4 text-surface opacity-0 peer-checked:opacity-100" />
      </span>
      <div className="min-w-0 flex-1">
        <label htmlFor={checkboxId} className={`block cursor-pointer break-words text-[1.0625rem] font-semibold leading-snug ${done ? 'text-muted line-through' : ''}`}>
          {task.title}
        </label>
        <span className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm font-medium text-muted">
          <span className="inline-flex items-center gap-1.5">
            <span aria-hidden className={`h-2.5 w-2.5 rounded-full ${AREA_DOT[task.area]}`} />
            {AREA_LABELS[task.area]}
            {task.estimate_min ? ` · ${task.estimate_min} min` : ''}
          </span>
          {task.postpone_count > 0 && <span className={task.postpone_count >= 3 ? 'font-semibold text-danger' : ''}>przeniesione {task.postpone_count}×</span>}
        </span>
      </div>
      {confirm ? (
        <span className="flex shrink-0 gap-1">
          <Button variant="danger" className="px-3" onClick={() => void deleteTask(task.id)}>
            Usuń
          </Button>
          <Button variant="ghost" className="px-3" onClick={() => setConfirm(false)}>
            Anuluj
          </Button>
        </span>
      ) : (
        <>
        {!done && task.planned_for !== null && task.planned_for <= today && (
          <button
            type="button"
            aria-label={`Przenieś na jutro: ${task.title}`}
            title="Na jutro"
            onClick={() => void postponeTask(task, shiftDate(today, 1))}
            className="grid h-11 w-11 shrink-0 place-items-center rounded-xl text-muted hover:bg-surface-2 hover:text-fg"
          >
            <Icon d={ICONS.tomorrow} className="h-5 w-5" />
          </button>
        )}
        {!done && calendarOn && (
          <button
            type="button"
            aria-label={`Dodaj do kalendarza: ${task.title}`}
            title="Do kalendarza"
            aria-expanded={toCal}
            onClick={() => setToCal((v) => !v)}
            className="grid h-11 w-11 shrink-0 place-items-center rounded-xl text-muted hover:bg-surface-2 hover:text-fg"
          >
            <Icon d={ICONS.week} className="h-5 w-5" />
          </button>
        )}
        <button
          type="button"
          aria-label={`Usuń zadanie: ${task.title}`}
          onClick={() => setConfirm(true)}
          className="grid h-11 w-11 shrink-0 place-items-center rounded-xl text-muted hover:bg-danger-soft hover:text-danger"
        >
          <Icon d={ICONS.trash} className="h-5 w-5" />
        </button>
        </>
      )}
      {toCal && <ToCalendar task={task} today={today} onClose={() => setToCal(false)} />}
    </li>
  );
}

function Group({ title, tasks, today, tone = 'default' }: { title: string; tasks: Task[]; today: string; tone?: 'default' | 'danger' | 'done' }) {
  if (!tasks.length) return null;
  const color = tone === 'danger' ? 'text-danger' : tone === 'done' ? 'text-ok' : 'text-fg';
  return (
    <section className="mt-7">
      <h2 className={`flex items-center gap-2 px-1 text-lg font-bold ${color}`}>
        {title}
        <span className="rounded-full bg-surface-2 px-2.5 py-0.5 text-sm font-semibold text-muted">{tasks.length}</span>
      </h2>
      <ul className="card mt-3 divide-y divide-border overflow-hidden">{tasks.map((t) => <TaskItem key={t.id} task={t} today={today} />)}</ul>
    </section>
  );
}

function Progress({ done, total }: { done: number; total: number }) {
  const pct = total ? Math.round((done / total) * 100) : 0;
  const msg = total === 0 ? 'Zaplanuj na dziś 1–3 najważniejsze rzeczy.' : done === total ? 'Wszystko na dziś zrobione. Dobra robota!' : `Zostało: ${total - done}. Krok po kroku.`;
  return (
    <section aria-label="Postęp dnia" className="card mt-5 p-5">
      <div className="flex items-baseline justify-between gap-3">
        <p className="text-base font-semibold">Dzisiejszy postęp</p>
        <p className="text-2xl font-extrabold tabular-nums">
          {done}<span className="text-lg font-bold text-muted"> / {total}</span>
        </p>
      </div>
      <div className="mt-3 h-3 overflow-hidden rounded-full bg-surface-2" role="progressbar" aria-label="Zadania na dziś zrobione" aria-valuemin={0} aria-valuemax={total} aria-valuenow={done}>
        <div className="h-full rounded-full bg-ok transition-all" style={{ width: `${pct}%` }} />
      </div>
      <p className="mt-2 text-[0.9375rem] text-muted">{msg}</p>
    </section>
  );
}

export function TasksPage() {
  const today = localDate();
  const tomorrow = shiftDate(today, 1);
  const tasks = useLiveQuery(() => getDb().tasks.filter((t) => t.deleted_at === null).toArray(), [], undefined);

  const [title, setTitle] = useState('');
  const [area, setArea] = useState<Area>('praca');
  const [when, setWhen] = useState<When>('today');
  const [estimate, setEstimate] = useState('');
  const [error, setError] = useState<string | null>(null);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    const minutes = estimate.trim() === '' ? null : Number(estimate);
    if (minutes !== null && (!Number.isInteger(minutes) || minutes < 0 || minutes > 1440)) {
      setError('Szacowany czas: liczba minut od 0 do 1440.');
      return;
    }
    try {
      await addTask({
        title,
        area,
        planned_for: when === 'today' ? today : when === 'tomorrow' ? tomorrow : null,
        estimate_min: minutes,
      });
      setTitle('');
      setEstimate('');
    } catch (err) {
      setError(err instanceof ValidationError ? 'Wpisz tytuł zadania.' : 'Nie udało się zapisać zadania.');
    }
  }

  const open = (tasks ?? []).filter((t) => t.status === 'open');
  const byTitle = (a: Task, b: Task) => a.id.localeCompare(b.id);
  const overdue = open.filter((t) => t.planned_for && t.planned_for < today).sort(byTitle);
  const forToday = open.filter((t) => t.planned_for === today).sort(byTitle);
  const later = open.filter((t) => t.planned_for && t.planned_for > today).sort((a, b) => (a.planned_for! < b.planned_for! ? -1 : 1));
  const someday = open.filter((t) => !t.planned_for).sort(byTitle);
  const doneToday = (tasks ?? []).filter((t) => t.status === 'done' && t.done_at && localDate(new Date(t.done_at)) === today);

  const WHEN: [When, string][] = [['today', 'Dziś'], ['tomorrow', 'Jutro'], ['none', 'Bez terminu']];
  const doneCount = doneToday.filter((t) => t.planned_for !== null && t.planned_for <= today).length;
  const totalToday = overdue.length + forToday.length + doneCount;

  return (
    <div>
      <p className="px-1 text-base font-semibold text-muted first-letter:uppercase">{dayFormat.format(new Date(`${today}T12:00:00Z`))}</p>
      <h1 className="px-1 text-3xl font-extrabold tracking-tight">Zadania</h1>

      <Progress done={doneCount} total={totalToday} />

      <form onSubmit={onSubmit} className="card mt-5 p-4" aria-label="Dodaj zadanie">
        <div className="flex gap-2">
          <label className="sr-only" htmlFor="task-title">Tytuł zadania</label>
          <input id="task-title" className={inputClass} placeholder="Co chcesz zrobić?" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={500} autoComplete="off" enterKeyHint="done" />
          <Button type="submit" variant="primary" className="shrink-0 px-4">
            <Icon d={ICONS.plus} className="h-5 w-5" />
            Dodaj
          </Button>
        </div>

        <fieldset className="mt-3">
          <legend className="sr-only">Na kiedy</legend>
          <div className="grid grid-cols-3 gap-1 rounded-xl bg-surface-2 p-1">
            {WHEN.map(([value, label]) => (
              <label key={value} className={`relative grid min-h-10 cursor-pointer place-items-center rounded-lg text-[0.9375rem] font-semibold ${when === value ? 'bg-surface text-fg shadow-sm dark:bg-accent-soft' : 'text-muted'}`}>
                <input type="radio" name="task-when" value={value} checked={when === value} onChange={() => setWhen(value)} className="absolute inset-0 cursor-pointer opacity-0" />
                {label}
              </label>
            ))}
          </div>
        </fieldset>

        <div className="mt-3 grid grid-cols-[1fr_7rem] gap-2">
          <div>
            <label className="mb-1 block px-1 text-sm font-semibold text-muted" htmlFor="task-area">Obszar</label>
            <select id="task-area" className={inputClass} value={area} onChange={(e) => setArea(e.target.value as Area)}>
              {AREAS.map((a) => <option key={a} value={a}>{AREA_LABELS[a]}</option>)}
            </select>
          </div>
          <div>
            <label className="mb-1 block px-1 text-sm font-semibold text-muted" htmlFor="task-estimate">
              Minuty
            </label>
            <input id="task-estimate" aria-label="Minuty: szacowany czas w minutach" className={inputClass} inputMode="numeric" placeholder="np. 30" value={estimate} onChange={(e) => setEstimate(e.target.value)} />
          </div>
        </div>
        {error && <p role="alert" className="mt-3 rounded-lg bg-danger-soft px-3 py-2 text-[0.9375rem] font-medium text-danger">{error}</p>}
      </form>

      <ImportPanel />

      {tasks === undefined ? (
        <p className="mt-8 px-1 text-base text-muted">Wczytywanie…</p>
      ) : open.length === 0 && doneToday.length === 0 ? (
        <div className="card mt-7 p-8 text-center">
          <p className="text-lg font-bold">Brak zadań</p>
          <p className="mt-1 text-base text-muted">Dodaj pierwsze zadanie powyżej. Wystarczy jedna rzecz na dziś.</p>
        </div>
      ) : (
        <>
          <Group title="Zaległe" tasks={overdue} tone="danger" today={today} />
          <Group title="Dziś" tasks={forToday} today={today} />
          <Group title="Zaplanowane później" tasks={later} today={today} />
          <Group title="Bez terminu" tasks={someday} today={today} />
          <Group title="Zrobione dziś" tasks={doneToday} tone="done" today={today} />
        </>
      )}
    </div>
  );
}
