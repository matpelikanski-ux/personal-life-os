import { useLiveQuery } from 'dexie-react-hooks';
import { useId, useState, type FormEvent } from 'react';
import { addTask, deleteTask, setTaskDone } from '../data/tasks';
import { getDb } from '../db/local';
import { ValidationError } from '../db/repo';
import { localDate, shiftDate } from '../domain/dates';
import { AREA_LABELS, AREAS, type Area, type Task } from '../domain/schema';
import { Button, inputClass } from '../ui/controls';

type When = 'today' | 'tomorrow' | 'none';

function TaskItem({ task }: { task: Task }) {
  const [confirm, setConfirm] = useState(false);
  const done = task.status === 'done';
  const checkboxId = useId();
  return (
    <li className="group flex items-start gap-3 border-b border-border py-2 last:border-0">
      <input
        id={checkboxId}
        type="checkbox"
        className="mt-1 h-5 w-5 shrink-0 accent-[var(--accent)]"
        checked={done}
        onChange={(e) => void setTaskDone(task, e.target.checked)}
      />
      <div className="min-w-0 flex-1">
        <label htmlFor={checkboxId} className={`block break-words text-sm ${done ? 'text-muted line-through' : ''}`}>
          {task.title}
        </label>
        <span className="text-xs text-muted">
          {AREA_LABELS[task.area]}
          {task.estimate_min ? ` · ${task.estimate_min} min` : ''}
        </span>
      </div>
      {confirm ? (
        <span className="flex gap-1">
          <Button variant="danger" onClick={() => void deleteTask(task.id)}>
            Usuń
          </Button>
          <Button variant="ghost" onClick={() => setConfirm(false)}>
            Anuluj
          </Button>
        </span>
      ) : (
        <Button variant="ghost" aria-label={`Usuń zadanie: ${task.title}`} onClick={() => setConfirm(true)}>
          Usuń
        </Button>
      )}
    </li>
  );
}

function Group({ title, tasks }: { title: string; tasks: Task[] }) {
  if (!tasks.length) return null;
  return (
    <section className="mt-6">
      <h2 className="text-xs font-semibold uppercase tracking-wide text-muted">
        {title} <span className="font-normal">({tasks.length})</span>
      </h2>
      <ul className="mt-2">{tasks.map((t) => <TaskItem key={t.id} task={t} />)}</ul>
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

  return (
    <div>
      <h1 className="text-2xl font-semibold">Zadania</h1>
      <form onSubmit={onSubmit} className="mt-4 grid gap-2 rounded-lg border border-border p-3 sm:grid-cols-[1fr_auto]" aria-label="Dodaj zadanie">
        <label className="sr-only" htmlFor="task-title">Tytuł zadania</label>
        <input id="task-title" className={inputClass} placeholder="Nowe zadanie…" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={500} autoComplete="off" />
        <Button type="submit" variant="primary">Dodaj</Button>
        <div className="flex flex-wrap gap-2 sm:col-span-2">
          <label className="sr-only" htmlFor="task-area">Obszar</label>
          <select id="task-area" className={`${inputClass} w-auto`} value={area} onChange={(e) => setArea(e.target.value as Area)}>
            {AREAS.map((a) => <option key={a} value={a}>{AREA_LABELS[a]}</option>)}
          </select>
          <label className="sr-only" htmlFor="task-when">Na kiedy</label>
          <select id="task-when" className={`${inputClass} w-auto`} value={when} onChange={(e) => setWhen(e.target.value as When)}>
            <option value="today">Dziś</option>
            <option value="tomorrow">Jutro</option>
            <option value="none">Bez terminu</option>
          </select>
          <label className="sr-only" htmlFor="task-estimate">Szacowany czas w minutach</label>
          <input id="task-estimate" className={`${inputClass} w-28`} inputMode="numeric" placeholder="min" value={estimate} onChange={(e) => setEstimate(e.target.value)} />
        </div>
        {error && <p role="alert" className="text-sm text-danger sm:col-span-2">{error}</p>}
      </form>

      {tasks === undefined ? (
        <p className="mt-6 text-sm text-muted">Wczytywanie…</p>
      ) : open.length === 0 && doneToday.length === 0 ? (
        <p className="mt-6 text-sm text-muted">Brak zadań. Dodaj pierwsze powyżej.</p>
      ) : (
        <>
          <Group title="Zaległe" tasks={overdue} />
          <Group title="Dziś" tasks={forToday} />
          <Group title="Zaplanowane później" tasks={later} />
          <Group title="Bez terminu" tasks={someday} />
          <Group title="Zrobione dziś" tasks={doneToday} />
        </>
      )}
    </div>
  );
}
