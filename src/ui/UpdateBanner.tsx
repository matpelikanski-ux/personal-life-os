import { useSyncExternalStore } from 'react';
import { isUpdateReady, subscribeUpdate } from '../lib/pwa';
import { Button } from './controls';

export function UpdateBanner() {
  const ready = useSyncExternalStore(subscribeUpdate, isUpdateReady, isUpdateReady);
  if (!ready) return null;
  return (
    <div role="status" className="flex items-center justify-between gap-3 border-b border-border bg-surface px-4 py-2 text-sm">
      Dostępna jest nowa wersja aplikacji.
      <Button variant="primary" onClick={() => window.location.reload()}>Odśwież</Button>
    </div>
  );
}
