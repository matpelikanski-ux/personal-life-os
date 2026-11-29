import { Link } from 'react-router';
import type { CalEvent } from '../domain/calendar';
import type { CachedDay } from '../lib/gcal';
import { Button, Icon } from './controls';
import { ICONS } from './icons';

const hhmm = (m: number) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
const timeFmt = new Intl.DateTimeFormat('pl-PL', { hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Warsaw' });

/** Karta „Kalendarz” na ekranie Dziś: wydarzenia z Kalendarza Google i przycisk odświeżenia. */
export function CalendarCard({ day, events, loading, error, onRefresh }: { day: CachedDay | null; events: CalEvent[]; loading: boolean; error: string | null; onRefresh: () => void }) {
  return (
    <section className="card p-5" aria-label="Kalendarz">
      <div className="flex items-center justify-between gap-3">
        <h2 className="flex items-center gap-2 text-lg font-bold">
          <Icon d={ICONS.week} className="h-5 w-5 text-accent" />
          Kalendarz
        </h2>
        <Button onClick={onRefresh} disabled={loading} className="px-3">
          {loading ? 'Pobieram…' : day ? 'Odśwież' : 'Pobierz'}
        </Button>
      </div>
      {error && <p role="alert" className="mt-3 rounded-lg bg-danger-soft px-3 py-2 text-[0.9375rem] font-medium text-danger">{error}</p>}
      {!day ? (
        <p className="mt-3 text-[0.9375rem] text-muted">Pobierz dzisiejsze wydarzenia z Kalendarza Google. Zajęty czas odejmę od planu dnia.</p>
      ) : events.length === 0 ? (
        <p className="mt-3 text-[0.9375rem] text-muted">Brak wydarzeń na dziś.</p>
      ) : (
        <ul className="mt-3 grid gap-2" aria-label="Wydarzenia na dziś">
          {events.map((e) => (
            <li key={e.id} className="flex items-baseline gap-3 rounded-xl bg-surface-2 px-3 py-2">
              <span className="w-24 shrink-0 text-sm font-bold tabular-nums text-muted">{e.start === null ? 'cały dzień' : `${hhmm(e.start)}–${hhmm(e.end!)}`}</span>
              <span className="min-w-0 break-words text-[1.0625rem] font-semibold">{e.title}</span>
            </li>
          ))}
        </ul>
      )}
      {day && <p className="mt-2 text-sm text-muted">Pobrano o {timeFmt.format(new Date(day.fetchedAt))}. <Link to="/ustawienia" className="underline underline-offset-2">Ustawienia kalendarza</Link></p>}
    </section>
  );
}
