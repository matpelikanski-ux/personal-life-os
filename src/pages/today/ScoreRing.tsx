export function ScoreRing({ score, label }: { score: number | null; label: string }) {
  const r = 34;
  const c = 2 * Math.PI * r;
  const pct = score ?? 0;
  const color = score === null ? 'var(--muted)' : score >= 80 ? 'var(--ok)' : score >= 50 ? 'var(--accent)' : 'var(--danger)';
  return (
    <div className="flex items-center gap-4">
      <svg viewBox="0 0 80 80" className="h-20 w-20 shrink-0 -rotate-90" aria-hidden>
        <circle cx="40" cy="40" r={r} fill="none" stroke="var(--surface-2)" strokeWidth="8" />
        <circle cx="40" cy="40" r={r} fill="none" stroke={color} strokeWidth="8" strokeLinecap="round" strokeDasharray={`${(pct / 100) * c} ${c}`} className="transition-all" />
      </svg>
      <div>
        <p className="text-sm font-semibold text-muted">Daily Score</p>
        <p className="text-4xl font-extrabold tabular-nums leading-none" aria-label={score === null ? 'Daily Score: brak' : `Daily Score: ${score} na 100`}>
          {score ?? '—'}
        </p>
        <p className="mt-1 text-sm text-muted">{label}</p>
      </div>
    </div>
  );
}
