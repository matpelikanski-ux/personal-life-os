import { useEffect, useRef, useState } from 'react';
import { resolveIntent, VOICE_EXAMPLES, type VoiceAction } from '../data/voice';
import { localDate } from '../domain/dates';
import { parseVoice } from '../domain/voice';
import { listenOnce, speechSupported, stopListening, voiceEnabled } from '../lib/speech';
import { Button, Icon } from './controls';

const MIC = 'M12 3a3 3 0 0 0-3 3v6a3 3 0 0 0 6 0V6a3 3 0 0 0-3-3zM5 11a7 7 0 0 0 14 0M12 18v3M8 21h8';

type State =
  | { s: 'idle' }
  | { s: 'listening'; forConfirm: boolean; action?: VoiceAction; heard?: string }
  | { s: 'proposal'; heard: string; action: VoiceAction; note?: string }
  | { s: 'result'; ok: boolean; text: string; heard?: string };

/** Przycisk mikrofonu i panel komend głosowych. Każda zmiana wymaga potwierdzenia głosem („tak”) lub przyciskiem. */
export function VoiceButton() {
  const [enabled, setEnabled] = useState(() => voiceEnabled() && speechSupported());
  const [state, setState] = useState<State>({ s: 'idle' });
  const mounted = useRef(true);

  useEffect(() => {
    mounted.current = true;
    const on = () => setEnabled(voiceEnabled() && speechSupported());
    window.addEventListener('lifeos-voice', on);
    return () => {
      mounted.current = false;
      window.removeEventListener('lifeos-voice', on);
      stopListening();
    };
  }, []);

  if (!enabled) return null;

  async function execute(action: VoiceAction, heard: string) {
    try {
      await action.run();
      setState({ s: 'result', ok: true, text: `Gotowe. ${action.description.replace(/\?$/, '')}.`, heard });
    } catch {
      setState({ s: 'result', ok: false, text: 'Nie udało się zapisać zmiany.', heard });
    }
  }

  async function listenConfirm(action: VoiceAction, heard: string) {
    setState({ s: 'listening', forConfirm: true, action, heard });
    try {
      const answer = parseVoice(await listenOnce(), localDate());
      if (!mounted.current) return;
      if (answer.kind === 'confirm') return void (await execute(action, heard));
      if (answer.kind === 'cancel') return setState({ s: 'result', ok: true, text: 'Anulowano. Nic nie zmieniłem.', heard });
      setState({ s: 'proposal', heard, action, note: 'Nie usłyszałem „tak” ani „nie”. Użyj przycisków.' });
    } catch {
      if (mounted.current) setState({ s: 'proposal', heard, action, note: 'Użyj przycisków albo naciśnij mikrofon i powiedz „tak”.' });
    }
  }

  async function start() {
    setState({ s: 'listening', forConfirm: false });
    try {
      const heard = await listenOnce();
      const today = localDate();
      const res = await resolveIntent(parseVoice(heard, today), today);
      if (!mounted.current) return;
      if (typeof res === 'string') return setState({ s: 'result', ok: false, text: res, heard });
      setState({ s: 'proposal', heard, action: res });
      void listenConfirm(res, heard);
    } catch (e) {
      if (mounted.current) setState({ s: 'result', ok: false, text: e instanceof Error ? e.message : 'Błąd rozpoznawania mowy.' });
    }
  }

  function close() {
    stopListening();
    setState({ s: 'idle' });
  }

  const listening = state.s === 'listening';
  const pending = state.s === 'proposal' || (state.s === 'listening' && state.forConfirm) ? (state as { action: VoiceAction; heard: string }) : null;

  return (
    <>
      {state.s !== 'idle' && (
        <section
          aria-label="Komendy głosowe"
          className="card fixed inset-x-3 bottom-40 z-30 mx-auto max-w-md p-4 md:bottom-24 md:right-6 md:left-auto md:w-96"
        >
          <div aria-live="polite" className="grid gap-2">
            {'heard' in state && state.heard && <p className="text-sm text-muted">Usłyszałem: „{state.heard}”</p>}
            {listening && !state.forConfirm && <p className="text-base font-semibold">Słucham… Powiedz polecenie.</p>}
            {pending && (
              <>
                <p className={`text-lg font-bold ${pending.action.danger ? 'text-danger' : ''}`}>{pending.action.description}</p>
                <p className="text-sm text-muted">{listening ? 'Słucham: powiedz „tak” albo „nie”.' : state.s === 'proposal' && state.note}</p>
                <div className="grid grid-cols-2 gap-2">
                  <Button variant={pending.action.danger ? 'danger' : 'primary'} onClick={() => { stopListening(); void execute(pending.action, pending.heard); }}>Potwierdź</Button>
                  <Button onClick={() => { stopListening(); setState({ s: 'result', ok: true, text: 'Anulowano. Nic nie zmieniłem.', heard: pending.heard }); }}>Anuluj</Button>
                </div>
              </>
            )}
            {state.s === 'result' && (
              <>
                <p role={state.ok ? 'status' : 'alert'} className={`rounded-lg px-3 py-2 text-[0.9375rem] font-semibold ${state.ok ? 'bg-ok-soft text-ok' : 'bg-danger-soft text-danger'}`}>{state.text}</p>
                {!state.ok && (
                  <details className="text-sm text-muted">
                    <summary className="cursor-pointer font-semibold">Przykładowe polecenia</summary>
                    <ul className="mt-1 list-disc pl-5">{VOICE_EXAMPLES.map((e) => <li key={e}>{e}</li>)}</ul>
                  </details>
                )}
              </>
            )}
            <p className="text-xs text-muted">Mowę rozpoznaje usługa Google w przeglądarce. Wyłączysz to w Ustawieniach.</p>
            <div className="flex justify-end">
              <Button variant="ghost" onClick={close}>Zamknij</Button>
            </div>
          </div>
        </section>
      )}
      <button
        type="button"
        aria-label={listening ? 'Zatrzymaj słuchanie' : 'Polecenie głosowe'}
        aria-pressed={listening}
        onClick={() => (listening ? close() : void start())}
        className={`fixed bottom-24 right-4 z-30 grid h-14 w-14 place-items-center rounded-full shadow-lg md:bottom-6 md:right-6 ${listening ? 'bg-danger text-surface motion-safe:animate-pulse' : 'bg-accent text-accent-fg'}`}
      >
        <Icon d={MIC} className="h-7 w-7" />
      </button>
    </>
  );
}
