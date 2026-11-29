import { useLiveQuery } from 'dexie-react-hooks';
import { getDb } from '../db/local';
import { useSyncState } from './useSyncState';

export function SyncBadge() {
  const s = useSyncState();
  const pending = useLiveQuery(() => getDb().outbox.count(), [], 0);
  const label = (() => {
    switch (s.kind) {
      case 'local-only':
        return 'Tylko na tym urządzeniu';
      case 'signed-out':
        return 'Niezalogowano';
      case 'offline':
        return pending ? `Offline · ${pending} w kolejce` : 'Offline';
      case 'syncing':
        return 'Synchronizacja…';
      case 'ok':
        return pending ? `${pending} w kolejce` : 'Zsynchronizowano';
      case 'error':
        return 'Błąd synchronizacji';
    }
  })();
  const tone =
    s.kind === 'ok' && !pending
      ? 'bg-ok-soft text-ok'
      : s.kind === 'error'
        ? 'bg-danger-soft text-danger'
        : 'bg-surface-2 text-muted';
  const dot = s.kind === 'ok' && !pending ? 'bg-ok' : s.kind === 'error' ? 'bg-danger' : 'bg-muted';
  return (
    <span role="status" aria-live="polite" title={s.kind === 'error' ? s.message : undefined} className={`inline-flex items-center gap-2 rounded-full px-3 py-1.5 text-sm font-semibold ${tone}`}>
      <span aria-hidden className={`h-2 w-2 rounded-full ${dot}`} />
      {label}
    </span>
  );
}
