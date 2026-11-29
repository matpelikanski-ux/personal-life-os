import { useState } from 'react';
import { endShugyo, setHabitStatus } from '../data/daily';
import type { HabitStatus } from '../domain/daily';
import type { Habit } from '../domain/schema';
import { SHUGYO_DAYS, shugyoProgress } from '../domain/shugyo';
import { Button } from './controls';

/**
 * Karta testu Shugyō: postęp 0–100 dni, zaliczenie dzisiejszego dnia (pełna wersja lub minimum),
 * najlepsza seria i liczba resetów. Używana na ekranach Dziś i Nawyki.
 */
export function ShugyoPanel({ habit, logs, today }: { habit: Habit; logs: ReadonlyMap<string, HabitStatus>; today: string }) {
  const [confirmEnd, setConfirmEnd] = useState(false);
  const p = shugyoProgress(habit.shugyo_start!, logs, today);
  const status = logs.get(today) ?? null;
  const done = p.completedOn !== null;
  const dayNumber = done ? SHUGYO_DAYS : p.todayDone ? p.current : p.current + 1;
  const pct = Math.round((p.current / SHUGYO_DAYS) * 100);

  return (
    <section className="card border-2 border-accent p-5" aria-label="Shugyō">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-sm font-bold uppercase tracking-wide text-accent">Shugyō 修行 · 100 dni</p>
          <h2 className="break-words text-xl font-extrabold">{habit.name}</h2>
          {habit.min_version && <p className="text-[0.9375rem] text-muted">Próg zaliczenia: {habit.min_version}</p>}
        </div>
        <p className="shrink-0 text-right">
          <span className="block text-sm font-semibold text-muted">{done ? 'ukończone' : 'dzień'}</span>
          <span className="block text-3xl font-extrabold tabular-nums leading-none">{dayNumber}</span>
          <span className="text-sm font-semibold text-muted">z {SHUGYO_DAYS}</span>
        </p>
      </div>

      <div className="mt-4 h-3 overflow-hidden rounded-full bg-surface-2" role="progressbar" aria-label="Postęp Shugyō" aria-valuemin={0} aria-valuemax={SHUGYO_DAYS} aria-valuenow={p.current}>
        <div className="h-full rounded-full bg-accent" style={{ width: `${pct}%` }} />
      </div>
      <p className="mt-2 text-sm font-medium text-muted">
        Zaliczone {p.current} z {SHUGYO_DAYS} · najlepsza seria {p.best} · resety {p.resets}
      </p>

      {done ? (
        <p role="status" className="mt-4 rounded-xl bg-ok-soft px-4 py-3 text-base font-bold text-ok">
          Zaliczone! 100 dni bez przerwy. Słowo dane sobie dotrzymane.
        </p>
      ) : (
        <>
          {p.lastReset && p.current === 0 && !p.todayDone && (
            <p className="mt-3 rounded-xl bg-danger-soft px-4 py-2 text-[0.9375rem] font-semibold text-danger">Wczoraj bez zaliczenia. Zaczynasz od dnia 1. Bez targowania się.</p>
          )}
          <div role="group" aria-label={`Zaliczenie Shugyō na dziś: ${habit.name}`} className="mt-4 grid grid-cols-2 gap-2">
            {(['full', 'minimal'] as const).map((s) => (
              <button
                key={s}
                type="button"
                aria-pressed={status === s}
                onClick={() => void setHabitStatus(habit.id, today, status === s ? null : s)}
                className={`min-h-12 rounded-xl border text-base font-semibold ${status === s ? 'border-ok bg-ok text-surface' : 'border-border bg-surface text-fg hover:bg-surface-2'}`}
              >
                {s === 'full' ? 'Pełna wersja' : 'Minimum'}
              </button>
            ))}
          </div>
          <p className="mt-2 text-sm text-muted">Odpoczynek, pominięcie albo brak wpisu do końca dnia oznacza powrót do dnia 1.</p>
        </>
      )}

      <div className="mt-3 flex flex-wrap justify-end gap-2">
        {confirmEnd ? (
          <>
            <Button variant="danger" onClick={() => void endShugyo(habit)}>{done ? 'Zakończ' : 'Przerwij Shugyō'}</Button>
            <Button variant="ghost" onClick={() => setConfirmEnd(false)}>Anuluj</Button>
          </>
        ) : (
          <Button variant="ghost" onClick={() => setConfirmEnd(true)}>{done ? 'Zakończ i wybierz nowe' : 'Przerwij'}</Button>
        )}
      </div>
    </section>
  );
}
