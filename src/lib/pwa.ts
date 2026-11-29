import { registerSW } from 'virtual:pwa-register';

type Listener = (ready: boolean) => void;
let updateReady = false;
const listeners = new Set<Listener>();

export const isUpdateReady = () => updateReady;
export function subscribeUpdate(l: Listener): () => void {
  listeners.add(l);
  return () => listeners.delete(l);
}

/**
 * Rejestracja service workera. Nowa wersja nie przeładowuje strony sama
 * (mogłaby przerwać wpisywanie) — pokazujemy baner „Odśwież”.
 */
export function startPwa(): void {
  if (!('serviceWorker' in navigator)) return;
  registerSW({
    immediate: true,
    onNeedReload: () => {
      updateReady = true;
      listeners.forEach((l) => l(true));
    },
  });
}
