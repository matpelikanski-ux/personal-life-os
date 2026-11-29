import type { ButtonHTMLAttributes, ReactNode } from 'react';

type Variant = 'primary' | 'secondary' | 'danger' | 'ghost';
const styles: Record<Variant, string> = {
  primary: 'bg-accent text-accent-fg font-semibold shadow-sm hover:brightness-110 active:brightness-95',
  secondary: 'border border-border bg-surface font-medium text-fg hover:bg-surface-2',
  danger: 'bg-danger-soft font-semibold text-danger hover:brightness-95',
  ghost: 'font-medium text-muted hover:bg-surface-2 hover:text-fg',
};

export function Button({ variant = 'secondary', className = '', ...rest }: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant }) {
  return (
    <button
      type="button"
      {...rest}
      className={`inline-flex min-h-12 items-center justify-center gap-2 rounded-xl px-4 text-base transition disabled:cursor-not-allowed disabled:opacity-50 ${styles[variant]} ${className}`}
    />
  );
}

export function Section({ title, children, description }: { title: string; description?: string; children: ReactNode }) {
  return (
    <section className="card p-5">
      <h2 className="text-lg font-bold">{title}</h2>
      {description && <p className="mt-1 text-[0.9375rem] text-muted">{description}</p>}
      <div className="mt-4">{children}</div>
    </section>
  );
}

export function Icon({ d, className = 'h-6 w-6' }: { d: string; className?: string }) {
  return (
    <svg aria-hidden viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d={d} />
    </svg>
  );
}

export const inputClass =
  'min-h-12 w-full rounded-xl border border-border bg-surface px-4 text-base text-fg placeholder:text-muted focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/40';

export const labelClass = 'text-[0.9375rem] font-semibold';
