/**
 * Rozpoznawanie mowy przez Web Speech API przeglądarki (pl-PL).
 * Uwaga: Chrome na Androidzie przetwarza mowę na serwerach Google — dlatego funkcja jest domyślnie wyłączona
 * i użytkownik włącza ją świadomie w Ustawieniach. Docs: https://developer.mozilla.org/docs/Web/API/SpeechRecognition
 */

interface RecognitionLike {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives: number;
  onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
  start(): void;
  abort(): void;
}
type RecognitionCtor = new () => RecognitionLike;

const ctor = (): RecognitionCtor | undefined => {
  const w = window as unknown as { SpeechRecognition?: RecognitionCtor; webkitSpeechRecognition?: RecognitionCtor };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition;
};

export const speechSupported = (): boolean => typeof window !== 'undefined' && !!ctor();

const KEY = 'lifeos.voice';
export function voiceEnabled(): boolean {
  try {
    return localStorage.getItem(KEY) === '1';
  } catch {
    return false;
  }
}
export function setVoiceEnabled(on: boolean) {
  try {
    if (on) localStorage.setItem(KEY, '1');
    else localStorage.removeItem(KEY);
  } catch {
    /* brak pamięci przeglądarki: przełącznik działa do przeładowania */
  }
  window.dispatchEvent(new Event('lifeos-voice'));
}

const ERRORS: Record<string, string> = {
  'not-allowed': 'Brak zgody na mikrofon. Zezwól na mikrofon dla tej strony w ustawieniach Chrome.',
  'service-not-allowed': 'Rozpoznawanie mowy jest niedostępne w tej przeglądarce.',
  'no-speech': 'Nic nie usłyszałem. Spróbuj jeszcze raz.',
  'audio-capture': 'Nie wykryto mikrofonu.',
  network: 'Rozpoznawanie mowy wymaga internetu.',
  aborted: 'Przerwano słuchanie.',
};

let active: RecognitionLike | null = null;

/** Słucha jednej wypowiedzi i zwraca tekst. */
export function listenOnce(): Promise<string> {
  const C = ctor();
  if (!C) return Promise.reject(new Error('Ta przeglądarka nie obsługuje rozpoznawania mowy.'));
  active?.abort();
  return new Promise((resolve, reject) => {
    const r = new C();
    active = r;
    r.lang = 'pl-PL';
    r.continuous = false;
    r.interimResults = false;
    r.maxAlternatives = 1;
    let done = false;
    r.onresult = (e) => {
      done = true;
      resolve(e.results[0]?.[0]?.transcript ?? '');
    };
    r.onerror = (e) => {
      done = true;
      reject(new Error(ERRORS[e.error] ?? 'Błąd rozpoznawania mowy.'));
    };
    r.onend = () => {
      if (active === r) active = null;
      if (!done) reject(new Error(ERRORS['no-speech']));
    };
    r.start();
  });
}

export function stopListening() {
  active?.abort();
  active = null;
}
