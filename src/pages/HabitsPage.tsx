import { useLiveQuery } from 'dexie-react-hooks';
import { useState, type FormEvent } from 'react';
import { addHabit, deleteHabit } from '../data/daily';
import { getDb } from '../db/local';
import { ValidationError } from '../db/repo';
import { ALL_DAYS_MASK, habitStreak, heatmapWeeks, STATUS_LABELS, WEEKDAY_SHORT, weekdayBit, type HabitStatus } from '../domain/daily';
import { localDate, shiftDate } from '../domain/dates';
import { AREA_LABELS, AREAS, type Area, type Habit } from '../domain/schema';
import { Button, Icon, inputClass, labelClass } from '../ui/controls';
import { ICONS } from '../ui/icons';

const CELL: Record<HabitStatus | 'none' | 'off', string> = {
  full: 'bg-ok',
  minimal: 'bg-ok/50',
  rest: 'bg-accent-soft',
  skipped: 'bg-danger/60',
  none: 'bg-surface-2 border border-border',
  off: 'bg-transparent border border-dashed border-border',
};

function DaysPicker({ mask, onChange }: { mask: number; onChange: (m: number) => void }) {
  return (
    <fieldset>
      <legend className={`${labelClass} mb-2`}>Dni tygodnia</legend>
      <div className="grid grid-cols-7 gap-1">
        {WEEKDAY_SHORT.map((label, i) => {
          const bit = weekdayBit(i + 1);
          const on = (mask & bit) !== 0;
          return (
            <label key={label} className={`relative grid min-h-11 cursor-pointer place-items-center rounded-lg border text-[0.9375rem] font-semibold has-[:focus-visible]:outline-3 has-[:focus-visible]:outline-accent ${on ? 'border-accent bg-accent text-accent-fg' : 'border-border bg-surface text-muted'}`}>
              <input
                type="checkbox"
                className="absolute inset-0 cursor-pointer opacity-0"
                checked={on}
                onChange={() => {
                  const next = mask ^ bit;
                  if (next) onChange(next);
                }}
              />
              {label}
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}

function NewHabitForm() {
  const [name, setName] = useState('');
  const [area, setArea] = useState<Area>('zdrowie');
  const [full, setFull] = useState('');
  const [min, setMin] = useState('');
  const [mask, setMask] = useState(ALL_DAYS_MASK);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    try {
      await addHabit({ name, area, full_version: full.trim() || null, min_version: min.trim() || null, days_mask: mask });
      setName('');
      setFull('');
      setMin('');
      setMask(ALL_DAYS_MASK);
    } catch (err) {
      setError(err instanceof ValidationError ? 'Wpisz nazwę nawyku.' : 'Nie udało się zapisać nawyku.');
    }
  }

  return (
    <form onSubmit={(e) => void submit(e)} className="card grid gap-3 p-5" aria-label="Nowy nawyk">
      <h2 className="text-lg font-bold">Nowy nawyk</h2>
      <label className={labelClass} htmlFor="habit-name">Nazwa</label>
      <input id="habit-name" className={inputClass} placeholder="np. Czytanie" value={name} onChange={(e) => setName(e.target.value)} maxLength={200} autoComplete="off" />
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="grid gap-1">
          <label className={labelClass} htmlFor="habit-full">Wersja pełna</label>
          <input id="habit-full" className={inputClass} placeholder="np. 20 stron" value={full} onChange={(e) => setFull(e.target.value)} maxLength={300} />
        </div>
        <div className="grid gap-1">
          <label className={labelClass} htmlFor="habit-min">Wersja minimum</label>
          <input id="habit-min" className={inputClass} placeholder="np. 1 strona" value={min} onChange={(e) => setMin(e.target.value)} maxLength={300} />
        </div>
      </div>
      <label className={labelClass} htmlFor="habit-area">Obszar</label>
      <select id="habit-area" className={inputClass} value={area} onChange={(e) => setArea(e.target.value as Area)}>
        {AREAS.map((a) => <option key={a} value={a}>{AREA_LABELS[a]}</option>)}
      </select>
      <DaysPicker mask={mask} onChange={setMask} />
      {error && <p role="alert" className="rounded-lg bg-danger-soft px-3 py-2 text-[0.9375rem] font-medium text-danger">{error}</p>}
      <Button type="submit" variant="primary">
        <Icon d={ICONS.plus} className="h-5 w-5" />
        Dodaj nawyk
      </Button>
    </form>
  );
}

function HabitCard({ habit, logs, today, recoveryDays }: { habit: Habit; logs: Map<string, HabitStatus>; today: string; recoveryDays: Set<string> }) {
  const [confirm, setConfirm] = useState(false);
  const streak = habitStreak(habit, logs, today, recoveryDays);
  const grid = heatmapWeeks(today, 8);
  const days = WEEKDAY_SHORT.filter((_, i) => habit.days_mask & weekdayBit(i + 1));
  const last28 = Array.from({ length: 28 }, (_, i) => logs.get(shiftDate(today, -i)));
  const doneCount = last28.filter((s) => s === 'full' || s === 'minimal').length;

  return (
    <li className="card p-5">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="break-words text-lg font-bold">{habit.name}</h3>
          <p className="text-sm font-medium text-muted">
            {AREA_LABELS[habit.area]} · {days.length === 7 ? 'codziennie' : days.join(', ')}
          </p>
        </div>
        <div className="shrink-0 text-right">
          <p className="text-2xl font-extrabold tabular-nums leading-none">{streak}</p>
          <p className="text-sm font-semibold text-muted">seria</p>
        </div>
      </div>
      {(habit.full_version || habit.min_version) && (
        <dl className="mt-3 grid grid-cols-2 gap-2 text-[0.9375rem]">
          <div className="rounded-lg bg-surface-2 px-3 py-2"><dt className="text-sm font-semibold text-muted">Pełna</dt><dd>{habit.full_version ?? '—'}</dd></div>
          <div className="rounded-lg bg-surface-2 px-3 py-2"><dt className="text-sm font-semibold text-muted">Minimum</dt><dd>{habit.min_version ?? '—'}</dd></div>
        </dl>
      )}
      <div className="mt-4">
        <p className="mb-2 text-sm font-semibold text-muted">Ostatnie 8 tygodni · zrobione {doneCount} z 28 ostatnich dni</p>
        <div className="flex gap-1" role="img" aria-label={`Heatmapa nawyku ${habit.name}: zrobione ${doneCount} z ostatnich 28 dni`}>
          {grid.map((week, w) => (
            <div key={w} className="grid gap-1">
              {week.map((date, d) => {
                if (!date) return <span key={d} className="h-[18px] w-[18px] rounded-[4px]" />;
                const due = (habit.days_mask & weekdayBit(d + 1)) !== 0;
                const s = logs.get(date);
                const cls = s ? CELL[s] : due ? CELL.none : CELL.off;
                return <span key={d} title={`${date}: ${s ? STATUS_LABELS[s] : due ? 'brak wpisu' : 'dzień wolny'}`} className={`h-[18px] w-[18px] rounded-[4px] ${cls} ${date === today ? 'ring-2 ring-accent' : ''}`} />;
              })}
            </div>
          ))}
        </div>
        <ul className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-sm text-muted" aria-hidden>
          {(['full', 'minimal', 'rest', 'skipped'] as const).map((k) => (
            <li key={k} className="inline-flex items-center gap-1.5"><span className={`h-3 w-3 rounded-[3px] ${CELL[k]}`} />{STATUS_LABELS[k]}</li>
          ))}
        </ul>
      </div>
      <div className="mt-3 flex justify-end gap-2">
        {confirm ? (
          <>
            <Button variant="danger" onClick={() => void deleteHabit(habit.id)}>Usuń nawyk</Button>
            <Button variant="ghost" onClick={() => setConfirm(false)}>Anuluj</Button>
          </>
        ) : (
          <Button variant="ghost" aria-label={`Usuń nawyk: ${habit.name}`} onClick={() => setConfirm(true)}>
            <Icon d={ICONS.trash} className="h-5 w-5" />
            Usuń
          </Button>
        )}
      </div>
    </li>
  );
}

export function HabitsPage() {
  const today = localDate();
  const db = getDb();
  const data = useLiveQuery(async () => {
    const [habits, logs, days] = await Promise.all([
      db.habits.filter((h) => h.deleted_at === null).toArray(),
      db.habit_logs.where('date').between(shiftDate(today, -400), today, true, true).filter((l) => l.deleted_at === null).toArray(),
      db.days.filter((d) => d.mode === 'recovery' && d.deleted_at === null).toArray(),
    ]);
    return { habits, logs, days };
  }, [today]);

  const byHabit = new Map<string, Map<string, HabitStatus>>();
  for (const l of data?.logs ?? []) {
    if (!byHabit.has(l.habit_id)) byHabit.set(l.habit_id, new Map());
    byHabit.get(l.habit_id)!.set(l.date, l.status);
  }
  const recoveryDays = new Set((data?.days ?? []).map((d) => d.date));
  const habits = (data?.habits ?? []).sort((a, b) => a.sort_order - b.sort_order);

  return (
    <div className="grid gap-5">
      <header className="px-1">
        <h1 className="text-3xl font-extrabold tracking-tight">Nawyki</h1>
        <p className="mt-1 text-base text-muted">Każdy nawyk ma wersję pełną i minimum. W gorszy dzień wystarczy minimum, żeby seria trwała.</p>
      </header>
      {data === undefined ? (
        <p className="px-1 text-base text-muted">Wczytywanie…</p>
      ) : (
        <>
          {habits.length > 0 && (
            <ul className="grid gap-4" aria-label="Twoje nawyki">
              {habits.map((h) => (
                <HabitCard key={h.id} habit={h} logs={byHabit.get(h.id) ?? new Map()} today={today} recoveryDays={recoveryDays} />
              ))}
            </ul>
          )}
          <NewHabitForm />
        </>
      )}
    </div>
  );
}
