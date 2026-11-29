import { useLiveQuery } from 'dexie-react-hooks';
import { useState, type FormEvent } from 'react';
import { addHabit, deleteHabit, startShugyo, updateHabit, type NewHabit } from '../data/daily';
import { getDb } from '../db/local';
import { ValidationError } from '../db/repo';
import { ALL_DAYS_MASK, habitStreak, heatmapWeeks, STATUS_LABELS, WEEKDAY_SHORT, weekdayBit, type HabitStatus } from '../domain/daily';
import { localDate, shiftDate } from '../domain/dates';
import { habitExistsOn } from '../domain/week';
import { AREA_LABELS, AREAS, type Area, type Habit } from '../domain/schema';
import { activeShugyo } from '../domain/shugyo';
import { Button, Icon, inputClass, labelClass } from '../ui/controls';
import { ICONS } from '../ui/icons';
import { ShugyoPanel } from '../ui/ShugyoPanel';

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

function HabitForm({ initial, title, submitLabel, onSubmit, onCancel }: { initial?: Habit; title: string; submitLabel: string; onSubmit: (h: NewHabit) => Promise<unknown>; onCancel?: () => void }) {
  const [name, setName] = useState(initial?.name ?? '');
  const [area, setArea] = useState<Area>(initial?.area ?? 'zdrowie');
  const [full, setFull] = useState(initial?.full_version ?? '');
  const [min, setMin] = useState(initial?.min_version ?? '');
  const [mask, setMask] = useState(initial?.days_mask ?? ALL_DAYS_MASK);
  const [error, setError] = useState<string | null>(null);
  const p = initial ? `edit-${initial.id}-` : 'habit-';

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    try {
      await onSubmit({ name, area, full_version: full.trim() || null, min_version: min.trim() || null, days_mask: mask });
      if (!initial) {
        setName('');
        setFull('');
        setMin('');
        setMask(ALL_DAYS_MASK);
      }
    } catch (err) {
      setError(err instanceof ValidationError ? 'Wpisz nazwę nawyku.' : 'Nie udało się zapisać nawyku.');
    }
  }

  return (
    <form onSubmit={(e) => void submit(e)} className={initial ? 'mt-4 grid gap-3' : 'card grid gap-3 p-5'} aria-label={title}>
      {!initial && <h2 className="text-lg font-bold">{title}</h2>}
      <label className={labelClass} htmlFor={`${p}name`}>Nazwa</label>
      <input id={`${p}name`} className={inputClass} placeholder="np. Czytanie" value={name} onChange={(e) => setName(e.target.value)} maxLength={200} autoComplete="off" />
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="grid gap-1">
          <label className={labelClass} htmlFor={`${p}full`}>Wersja pełna</label>
          <input id={`${p}full`} className={inputClass} placeholder="np. 20 stron" value={full} onChange={(e) => setFull(e.target.value)} maxLength={300} />
        </div>
        <div className="grid gap-1">
          <label className={labelClass} htmlFor={`${p}min`}>Wersja minimum</label>
          <input id={`${p}min`} className={inputClass} placeholder="np. 1 strona" value={min} onChange={(e) => setMin(e.target.value)} maxLength={300} />
        </div>
      </div>
      <label className={labelClass} htmlFor={`${p}area`}>Obszar</label>
      <select id={`${p}area`} className={inputClass} value={area} onChange={(e) => setArea(e.target.value as Area)}>
        {AREAS.map((a) => <option key={a} value={a}>{AREA_LABELS[a]}</option>)}
      </select>
      <DaysPicker mask={mask} onChange={setMask} />
      {error && <p role="alert" className="rounded-lg bg-danger-soft px-3 py-2 text-[0.9375rem] font-medium text-danger">{error}</p>}
      <div className={onCancel ? 'grid grid-cols-2 gap-2' : 'grid'}>
        <Button type="submit" variant="primary">
          {!initial && <Icon d={ICONS.plus} className="h-5 w-5" />}
          {submitLabel}
        </Button>
        {onCancel && <Button onClick={onCancel}>Anuluj</Button>}
      </div>
    </form>
  );
}

function ShugyoStart({ habit, today, onClose }: { habit: Habit; today: string; onClose: () => void }) {
  const [threshold, setThreshold] = useState(habit.min_version ?? '');
  const [error, setError] = useState<string | null>(null);
  const fid = `shugyo-${habit.id}`;

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!threshold.trim()) {
      setError('Ustal próg zaliczenia na gorszy dzień, zanim zaczniesz.');
      return;
    }
    if (await startShugyo(habit, threshold, today)) onClose();
    else setError('Inny nawyk ma już aktywne Shugyō. Najpierw je zakończ.');
  }

  return (
    <form onSubmit={(e) => void submit(e)} className="mt-4 grid gap-3 rounded-xl border-2 border-accent bg-accent-soft/40 p-4" aria-label={`Start Shugyō: ${habit.name}`}>
      <p className="text-[0.9375rem]">
        <strong>Shugyō to 100 kolejnych dni.</strong> Każdy dzień musisz zaliczyć co najmniej minimum. Pominięcie, odpoczynek albo brak wpisu oznacza powrót do dnia 1, bez wyjątków.
      </p>
      <label className={labelClass} htmlFor={fid}>Próg zaliczenia na gorszy dzień</label>
      <input id={fid} className={inputClass} placeholder="np. 10 minut czytania" value={threshold} onChange={(e) => setThreshold(e.target.value)} maxLength={300} />
      {error && <p role="alert" className="rounded-lg bg-danger-soft px-3 py-2 text-[0.9375rem] font-medium text-danger">{error}</p>}
      <div className="grid grid-cols-2 gap-2">
        <Button type="submit" variant="primary">Zaczynam dziś</Button>
        <Button onClick={onClose}>Anuluj</Button>
      </div>
    </form>
  );
}

function HabitCard({ habit, logs, today, recoveryDays, onMove, canStartShugyo }: { habit: Habit; logs: Map<string, HabitStatus>; today: string; recoveryDays: Set<string>; onMove: (dir: -1 | 1) => void; canStartShugyo: boolean }) {
  const [confirm, setConfirm] = useState(false);
  const [starting, setStarting] = useState(false);
  const [editing, setEditing] = useState(false);
  const streak = habitStreak(habit, logs, today, recoveryDays);
  const grid = heatmapWeeks(today, 8);
  const days = WEEKDAY_SHORT.filter((_, i) => habit.days_mask & weekdayBit(i + 1));
  const last28 = Array.from({ length: 28 }, (_, i) => logs.get(shiftDate(today, -i)));
  const age = Array.from({ length: 28 }, (_, i) => shiftDate(today, -i)).filter((d) => habitExistsOn(habit, d)).length;
  const doneCount = last28.filter((s) => s === 'full' || s === 'minimal').length;

  return (
    <li className="card p-5">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="break-words text-lg font-bold">
            {habit.name}
            {habit.shugyo_start && <span className="ml-2 inline-block rounded-full bg-accent px-2 py-0.5 align-middle text-xs font-bold text-accent-fg">Shugyō</span>}
          </h3>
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
        <p className="mb-2 text-sm font-semibold text-muted">Ostatnie 8 tygodni · zrobione {doneCount} z {age} ostatnich dni</p>
        <div className="flex gap-1" role="img" aria-label={`Heatmapa nawyku ${habit.name}: zrobione ${doneCount} z ostatnich ${age} dni`}>
          {grid.map((week, w) => (
            <div key={w} className="grid gap-1">
              {week.map((date, d) => {
                if (!date) return <span key={d} className="h-[18px] w-[18px] rounded-[4px]" />;
                const due = (habit.days_mask & weekdayBit(d + 1)) !== 0 && habitExistsOn(habit, date);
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
      {editing && (
        <HabitForm
          initial={habit}
          title={`Edycja nawyku: ${habit.name}`}
          submitLabel="Zapisz"
          onSubmit={async (h) => {
            await updateHabit(habit, h);
            setEditing(false);
          }}
          onCancel={() => setEditing(false)}
        />
      )}
      {starting && <ShugyoStart habit={habit} today={today} onClose={() => setStarting(false)} />}
      <div className="mt-3 flex flex-wrap items-center justify-end gap-1">
        {canStartShugyo && !starting && <Button variant="ghost" onClick={() => setStarting(true)}>Rozpocznij Shugyō</Button>}
        <button type="button" aria-label={`Przesuń wyżej: ${habit.name}`} onClick={() => onMove(-1)} className="grid h-11 w-11 place-items-center rounded-xl text-muted hover:bg-surface-2 hover:text-fg">
          <Icon d="M12 19V5M6 11l6-6 6 6" className="h-5 w-5" />
        </button>
        <button type="button" aria-label={`Przesuń niżej: ${habit.name}`} onClick={() => onMove(1)} className="grid h-11 w-11 place-items-center rounded-xl text-muted hover:bg-surface-2 hover:text-fg">
          <Icon d="M12 5v14M6 13l6 6 6-6" className="h-5 w-5" />
        </button>
        {!editing && <Button variant="ghost" onClick={() => setEditing(true)}>Edytuj</Button>}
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
  const habits = (data?.habits ?? []).sort((a, b) => a.sort_order - b.sort_order || a.id.localeCompare(b.id));
  const shugyo = activeShugyo(habits);

  /** Zamiana miejscami z sąsiadem; numeracja jest porządkowana od nowa, by uniknąć remisów. */
  async function move(h: Habit, dir: -1 | 1) {
    const i = habits.findIndex((x) => x.id === h.id);
    const j = i + dir;
    if (j < 0 || j >= habits.length) return;
    const order = [...habits];
    [order[i], order[j]] = [order[j]!, order[i]!];
    for (const [idx, x] of order.entries()) if (x.sort_order !== idx) await updateHabit(x, { sort_order: idx });
  }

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
          {shugyo ? (
            <ShugyoPanel habit={shugyo} logs={byHabit.get(shugyo.id) ?? new Map()} today={today} />
          ) : (
            habits.length > 0 && (
              <p className="card px-5 py-4 text-[0.9375rem] text-muted">
                <strong className="text-fg">Test Shugyō:</strong> wybierz jeden nawyk i rób go codziennie przez 100 dni. Pominięty dzień = powrót do dnia 1. Kliknij „Rozpocznij Shugyō” przy nawyku.
              </p>
            )
          )}
          {habits.length > 0 && (
            <ul className="grid gap-4" aria-label="Twoje nawyki">
              {habits.map((h) => (
                <HabitCard key={h.id} habit={h} logs={byHabit.get(h.id) ?? new Map()} today={today} recoveryDays={recoveryDays} onMove={(dir) => void move(h, dir)} canStartShugyo={!shugyo} />
              ))}
            </ul>
          )}
          <HabitForm title="Nowy nawyk" submitLabel="Dodaj nawyk" onSubmit={addHabit} />
        </>
      )}
    </div>
  );
}
