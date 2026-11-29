import { useCallback, useState } from 'react';
import { cachedEvents, getClientId, refreshDay, type CachedDay } from '../lib/gcal';

/** Wydarzenia z Kalendarza Google na dany dzień: z lokalnej pamięci, odświeżane kliknięciem. */
export function useDayCalendar(date: string) {
  const [day, setDay] = useState<CachedDay | null>(() => cachedEvents(date));
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const configured = !!getClientId();
  const current = day?.date === date ? day : cachedEvents(date);

  const refresh = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setDay(await refreshDay(date));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Nie udało się pobrać kalendarza.');
    } finally {
      setLoading(false);
    }
  }, [date]);

  return { configured, day: current, events: current?.events ?? [], loading, error, refresh };
}
