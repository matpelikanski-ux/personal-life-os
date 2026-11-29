import { useLiveQuery } from 'dexie-react-hooks';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { signOutAndWipe, useSession } from '../data/session';
import { getDb } from '../db/local';
import { authErrorFromHash, polishAuthError, type AuthMsg as Msg } from '../lib/authMessages';
import { exportAll, importBackup, type ImportReport } from '../lib/backup';
import { localDate } from '../domain/dates';
import { getThemePref, setThemePref, type ThemePref } from '../lib/theme';
import { supabase } from '../sync/supabase';
import { requestSync, scheduleSync } from '../sync/service';
import { Button, inputClass, labelClass, Section } from '../ui/controls';
import { saveProfile, useProfile } from '../data/profile';
import { downloadIcs } from '../lib/ics';
import { WEEKDAY_SHORT } from '../domain/daily';
import { useSyncState } from '../ui/useSyncState';
import { setVoiceEnabled, speechSupported, voiceEnabled } from '../lib/speech';
import { VOICE_EXAMPLES } from '../data/voice';
import { forgetCalendar, getClientId, isValidClientId, refreshDay, setClientId } from '../lib/gcal';

/** Adres, na który ma wrócić link z maila: zawsze bieżąca wersja aplikacji (produkcja lub podgląd). */
const redirectTo = () => `${window.location.origin}/ustawienia`;
const linkErrorFromUrl = () => authErrorFromHash(window.location.hash);

function AccountSection() {
  const session = useSession();
  const sync = useSyncState();
  const pending = useLiveQuery(() => getDb().outbox.count(), [], 0);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [msg, setMsg] = useState<Msg | null>(linkErrorFromUrl);
  const [busy, setBusy] = useState(false);
  const [confirmOut, setConfirmOut] = useState(false);

  useEffect(() => {
    if (/error(_code)?=/.test(window.location.hash)) history.replaceState(null, '', window.location.pathname);
  }, []);

  if (!supabase) {
    return (
      <Section title="Konto i synchronizacja" description="Serwer synchronizacji nie jest jeszcze skonfigurowany. Dane są zapisywane tylko na tym urządzeniu — rób regularnie kopię zapasową.">
        <p className="text-[0.9375rem] text-muted">Konfiguracja: zmienne VITE_SUPABASE_URL i VITE_SUPABASE_ANON_KEY (patrz README).</p>
      </Section>
    );
  }
  if (session === undefined) return <Section title="Konto i synchronizacja"><p className="text-base text-muted">Wczytywanie…</p></Section>;

  async function auth(e: FormEvent, mode: 'in' | 'up') {
    e.preventDefault();
    if (!supabase) return;
    setBusy(true);
    setMsg(null);
    const { error } =
      mode === 'in'
        ? await supabase.auth.signInWithPassword({ email, password })
        : await supabase.auth.signUp({ email, password, options: { emailRedirectTo: redirectTo() } });
    setBusy(false);
    if (error) setMsg(polishAuthError(error.message));
    else if (mode === 'up') setMsg({ kind: 'info', text: 'Konto utworzone. Otwórz link z maila (sprawdź też spam) w tej przeglądarce, potem zaloguj się tutaj.', resend: true });
    setPassword('');
  }

  async function resend() {
    if (!supabase || !email) {
      setMsg({ kind: 'error', text: 'Wpisz adres e-mail, na który wysłać link.', resend: true });
      return;
    }
    setBusy(true);
    const { error } = await supabase.auth.resend({ type: 'signup', email, options: { emailRedirectTo: redirectTo() } });
    setBusy(false);
    setMsg(error ? polishAuthError(error.message) : { kind: 'info', text: `Wysłano nowy link na ${email}. Sprawdź skrzynkę (także spam).` });
  }

  if (!session) {
    return (
      <Section title="Konto i synchronizacja" description="Zaloguj się, aby synchronizować dane między telefonem, tabletem i komputerem. Bez logowania aplikacja działa lokalnie.">
        <form className="grid gap-2" onSubmit={(e) => void auth(e, 'in')}>
          <label className={labelClass} htmlFor="email">E-mail</label>
          <input id="email" type="email" autoComplete="email" required className={inputClass} value={email} onChange={(e) => setEmail(e.target.value)} />
          <label className={`${labelClass} mt-2`} htmlFor="password">Hasło (min. 12 znaków)</label>
          <input id="password" type="password" autoComplete="current-password" required minLength={12} className={inputClass} value={password} onChange={(e) => setPassword(e.target.value)} />
          <div className="mt-3 grid grid-cols-2 gap-2">
            <Button type="submit" variant="primary" disabled={busy}>Zaloguj</Button>
            <Button variant="secondary" disabled={busy || password.length < 12 || !email} onClick={(e) => void auth(e, 'up')}>Załóż konto</Button>
          </div>
          {msg && <p role={msg.kind === 'error' ? 'alert' : 'status'} className={`mt-2 rounded-lg px-3 py-2 text-[0.9375rem] font-medium ${msg.kind === 'error' ? 'bg-danger-soft text-danger' : 'bg-accent-soft text-fg'}`}>{msg.text}</p>}
          {msg?.resend && (
            <Button variant="ghost" disabled={busy} onClick={() => void resend()}>Wyślij link ponownie</Button>
          )}
        </form>
      </Section>
    );
  }

  return (
    <Section title="Konto i synchronizacja">
      <p className="text-base">Zalogowano jako <strong>{session.user.email}</strong></p>
      <p className="mt-1 text-[0.9375rem] text-muted">
        {sync.kind === 'ok' && `Ostatnia synchronizacja: ${new Date(sync.at).toLocaleTimeString('pl-PL')}`}
        {sync.kind === 'error' && `Błąd: ${sync.message}`}
        {sync.kind === 'offline' && 'Brak połączenia — zmiany czekają w kolejce.'}
        {sync.kind === 'syncing' && 'Synchronizacja…'}
        {pending > 0 && ` · Zmian w kolejce: ${pending}`}
      </p>
      <div className="mt-4 flex flex-wrap gap-2">
        <Button onClick={() => void requestSync()}>Synchronizuj teraz</Button>
        {confirmOut ? (
          <>
            <Button variant="danger" onClick={() => void signOutAndWipe().then(() => setConfirmOut(false))}>
              {pending > 0 ? `Wyloguj i odrzuć ${pending} niewysłanych zmian` : 'Wyloguj i usuń dane z tego urządzenia'}
            </Button>
            <Button variant="ghost" onClick={() => setConfirmOut(false)}>Anuluj</Button>
          </>
        ) : (
          <Button variant="ghost" onClick={() => setConfirmOut(true)}>Wyloguj</Button>
        )}
      </div>
    </Section>
  );
}

function BackupSection() {
  const fileRef = useRef<HTMLInputElement>(null);
  const [report, setReport] = useState<ImportReport | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function doExport() {
    const data = await exportAll(getDb());
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `lifeos-kopia-${localDate()}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }

  async function doImport(file: File) {
    setError(null);
    setReport(null);
    try {
      setReport(await importBackup(getDb(), await file.text()));
      scheduleSync(0);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Nie udało się wczytać kopii.');
    } finally {
      if (fileRef.current) fileRef.current.value = '';
    }
  }

  return (
    <Section title="Kopia zapasowa" description="Pełny eksport wszystkich danych do pliku JSON i odtworzenie z pliku. Import niczego nie usuwa — nowsza wersja rekordu wygrywa.">
      <div className="grid gap-2 sm:grid-cols-2">
        <Button variant="primary" onClick={() => void doExport()}>Eksportuj dane (JSON)</Button>
        <Button onClick={() => fileRef.current?.click()}>Importuj z pliku…</Button>
        <input ref={fileRef} type="file" accept="application/json,.json" className="sr-only" aria-label="Plik kopii zapasowej" onChange={(e) => e.target.files?.[0] && void doImport(e.target.files[0])} />
      </div>
      {error && <p role="alert" className="mt-3 rounded-lg bg-danger-soft px-3 py-2 text-[0.9375rem] font-medium text-danger">{error}</p>}
      {report && (
        <p role="status" className="mt-3 rounded-lg bg-surface-2 px-3 py-2 text-[0.9375rem]">
          Dodano: {report.added}, zaktualizowano: {report.updated}, pominięto (bez zmian lub nowsze lokalnie): {report.skipped}
          {report.invalid.length > 0 && `, odrzucono jako błędne: ${report.invalid.length}`}.
        </p>
      )}
    </Section>
  );
}

const WEEKDAY_LONG = ['poniedziałek', 'wtorek', 'środa', 'czwartek', 'piątek', 'sobota', 'niedziela'];

function TimeField({ id, label, value, onSave }: { id: string; label: string; value: string | null; onSave: (v: string | null) => void }) {
  return (
    <div className="grid gap-1">
      <label className={labelClass} htmlFor={id}>{label}</label>
      <input id={id} type="time" className={inputClass} defaultValue={value ?? ''} onBlur={(e) => e.target.value !== (value ?? '') && onSave(e.target.value || null)} />
    </div>
  );
}

function ProfileSection() {
  const p = useProfile();
  if (!p) return <Section title="Mój dzień"><p className="text-base text-muted">Wczytywanie…</p></Section>;
  return (
    <Section title="Mój dzień" description="Godziny służą do sprawdzania, czy plan dnia jest realny, i do przypomnień w kalendarzu. Praca liczona jest od poniedziałku do piątku.">
      <div className="grid gap-4">
        <div className="grid grid-cols-2 gap-3">
          <TimeField key={`work-start-${p.work_start}`} id="work-start" label="Praca od" value={p.work_start} onSave={(v) => void saveProfile({ work_start: v })} />
          <TimeField key={`work-end-${p.work_end}`} id="work-end" label="Praca do" value={p.work_end} onSave={(v) => void saveProfile({ work_end: v })} />
          <TimeField key={`sleep-end-${p.sleep_end}`} id="sleep-end" label="Pobudka" value={p.sleep_end} onSave={(v) => void saveProfile({ sleep_end: v })} />
          <TimeField key={`sleep-start-${p.sleep_start}`} id="sleep-start" label="Sen od" value={p.sleep_start} onSave={(v) => void saveProfile({ sleep_start: v })} />
          <TimeField key={`morning-${p.morning_time}`} id="morning" label="Poranny plan" value={p.morning_time} onSave={(v) => void saveProfile({ morning_time: v })} />
          <TimeField key={`evening-${p.evening_time}`} id="evening" label="Zamknięcie dnia" value={p.evening_time} onSave={(v) => void saveProfile({ evening_time: v })} />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div className="grid gap-1">
            <label className={labelClass} htmlFor="buffer">Bufor na nieprzewidziane</label>
            <select id="buffer" className={inputClass} value={p.buffer_pct} onChange={(e) => void saveProfile({ buffer_pct: Number(e.target.value) })}>
              {[0, 10, 20, 30, 40, 50].map((v) => <option key={v} value={v}>{v}%</option>)}
            </select>
          </div>
          <div className="grid gap-1">
            <label className={labelClass} htmlFor="review-dow">Przegląd tygodnia</label>
            <select id="review-dow" className={inputClass} value={p.weekly_review_dow} onChange={(e) => void saveProfile({ weekly_review_dow: Number(e.target.value) })}>
              {WEEKDAY_SHORT.map((_, i) => <option key={i} value={i + 1}>{WEEKDAY_LONG[i]}</option>)}
            </select>
          </div>
        </div>
      </div>
    </Section>
  );
}

function RemindersSection() {
  const p = useProfile();
  const ready = !!p && (!!p.morning_time || !!p.evening_time);
  return (
    <Section title="Przypomnienia w kalendarzu" description="Pobierz plik kalendarza z codziennym porannym planem, zamknięciem dnia i cotygodniowym przeglądem. Otwórz go na telefonie i dodaj do Kalendarza Google (lub dowolnego innego). Przypomnienia działają bez internetu i bez serwera.">
      <Button variant="primary" disabled={!ready} onClick={() => p && downloadIcs(p, window.location.origin)}>
        Pobierz przypomnienia (.ics)
      </Button>
      {!ready && <p className="mt-2 text-[0.9375rem] text-muted">Najpierw ustaw godzinę porannego planu lub zamknięcia dnia w sekcji „Mój dzień”.</p>}
    </Section>
  );
}

function CalendarSection() {
  const [saved, setSaved] = useState(getClientId());
  const [value, setValue] = useState(saved);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  function save(e: FormEvent) {
    e.preventDefault();
    if (!isValidClientId(value)) {
      setMsg({ ok: false, text: 'To nie wygląda na Client ID. Powinien kończyć się na „.apps.googleusercontent.com”.' });
      return;
    }
    setClientId(value);
    setSaved(value.trim());
    setMsg({ ok: true, text: 'Zapisano. Teraz kliknij „Połącz i sprawdź”.' });
  }

  async function connect() {
    setBusy(true);
    setMsg(null);
    try {
      const day = await refreshDay(localDate());
      setMsg({ ok: true, text: `Połączono. Wydarzenia na dziś: ${day.events.length}.` });
    } catch (err) {
      setMsg({ ok: false, text: err instanceof Error ? err.message : 'Nie udało się połączyć.' });
    } finally {
      setBusy(false);
    }
  }

  return (
    <Section
      title="Kalendarz Google"
      description="Pokazuje dzisiejsze wydarzenia na ekranie Dziś i odejmuje je od czasu w planie. Zadanie możesz dodać do kalendarza przyciskiem przy zadaniu. Połączenie działa w przeglądarce, bez naszego serwera; Google prosi o potwierdzenie mniej więcej co godzinę."
    >
      <form onSubmit={save} className="grid gap-2" aria-label="Client ID Google">
        <label className={labelClass} htmlFor="gcal-client">Client ID (z Google Cloud)</label>
        <input id="gcal-client" className={inputClass} value={value} onChange={(e) => setValue(e.target.value)} placeholder="1234…apps.googleusercontent.com" autoComplete="off" spellCheck={false} />
        <div className="grid grid-cols-2 gap-2">
          <Button type="submit">Zapisz</Button>
          <Button variant="primary" disabled={!saved || busy} onClick={() => void connect()}>{busy ? 'Łączę…' : 'Połącz i sprawdź'}</Button>
        </div>
      </form>
      {msg && <p role={msg.ok ? 'status' : 'alert'} className={`mt-3 rounded-lg px-3 py-2 text-[0.9375rem] font-medium ${msg.ok ? 'bg-ok-soft text-ok' : 'bg-danger-soft text-danger'}`}>{msg.text}</p>}
      {saved && (
        <Button variant="ghost" className="mt-2" onClick={() => { forgetCalendar(); setSaved(''); setValue(''); setMsg({ ok: true, text: 'Odłączono kalendarz na tym urządzeniu.' }); }}>
          Odłącz na tym urządzeniu
        </Button>
      )}
      <p className="mt-2 text-sm text-muted">Client ID nie jest hasłem. Jest zapisany tylko na tym urządzeniu. Instrukcja: docs/GOOGLE_CALENDAR.md w repozytorium.</p>
    </Section>
  );
}

function VoiceSection() {
  const supported = speechSupported();
  const [on, setOn] = useState(() => voiceEnabled());
  return (
    <Section
      title="Komendy głosowe"
      description="Przycisk mikrofonu na każdym ekranie: dodawanie, odhaczanie, przenoszenie i usuwanie zadań, nawyki i tryb dnia. Każdą zmianę potwierdzasz słowem „tak” albo przyciskiem."
    >
      <p className="mb-3 rounded-lg bg-surface-2 px-3 py-2 text-[0.9375rem]">
        <strong>Prywatność:</strong> Chrome na Androidzie zamienia mowę na tekst na serwerach Google. To, co powiesz, trafia do tej usługi. Polecenie rozpoznaje już sama aplikacja, bez AI. Domyślnie wyłączone.
      </p>
      {supported ? (
        <label className="flex min-h-12 cursor-pointer items-center gap-3 text-base font-semibold">
          <input type="checkbox" className="h-6 w-6 accent-[var(--accent)]" checked={on} onChange={(e) => { setOn(e.target.checked); setVoiceEnabled(e.target.checked); }} />
          Włącz komendy głosowe na tym urządzeniu
        </label>
      ) : (
        <p className="text-[0.9375rem] text-muted">Ta przeglądarka nie obsługuje rozpoznawania mowy. Użyj Chrome na Androidzie lub komputerze.</p>
      )}
      <details className="mt-3 text-[0.9375rem]">
        <summary className="cursor-pointer font-semibold">Przykładowe polecenia</summary>
        <ul className="mt-2 list-disc pl-5 text-muted">{VOICE_EXAMPLES.map((e) => <li key={e}>„{e}”</li>)}</ul>
      </details>
    </Section>
  );
}

function ThemeSection() {
  const [pref, setPref] = useState<ThemePref>(getThemePref());
  const options: [ThemePref, string][] = [['system', 'Systemowy'], ['light', 'Jasny'], ['dark', 'Ciemny']];
  return (
    <Section title="Wygląd">
      <fieldset>
        <legend className="sr-only">Motyw</legend>
        <div className="grid grid-cols-3 gap-1 rounded-xl bg-surface-2 p-1">
          {options.map(([value, label]) => (
            <label key={value} className={`relative grid min-h-11 cursor-pointer place-items-center rounded-lg text-base font-semibold ${pref === value ? 'bg-surface text-fg shadow-sm dark:bg-accent-soft' : 'text-muted'}`}>
              <input type="radio" name="theme" value={value} checked={pref === value} onChange={() => { setPref(value); setThemePref(value); }} className="absolute inset-0 cursor-pointer opacity-0" />
              {label}
            </label>
          ))}
        </div>
      </fieldset>
    </Section>
  );
}

export function SettingsPage() {
  return (
    <div className="grid gap-5">
      <h1 className="px-1 text-3xl font-extrabold tracking-tight">Ustawienia</h1>
      <AccountSection />
      <ProfileSection />
      <RemindersSection />
      <CalendarSection />
      <VoiceSection />
      <BackupSection />
      <ThemeSection />
    </div>
  );
}
