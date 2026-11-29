/** Źródło czasu — podmienialne w testach. */
export const clock = { now: (): Date => new Date() };

/** Znacznik zmiany zawsze późniejszy niż poprzedni, nawet przy cofniętym zegarze urządzenia. */
export function nextUpdatedAt(previous?: string | null): string {
  const now = clock.now().getTime();
  const prev = previous ? Date.parse(previous) : 0;
  return new Date(Math.max(now, prev + 1)).toISOString();
}
