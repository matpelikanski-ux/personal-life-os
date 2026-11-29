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
import { useSyncState } from '../ui/useSyncState';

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
      <BackupSection />
      <ThemeSection />
    </div>
  );
}
