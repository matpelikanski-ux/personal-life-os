/** Przełącznik segmentowy oparty na natywnych radio (dostępny z klawiatury i czytnika ekranu). */
export function Segmented<T extends string | number>({
  name,
  legend,
  value,
  options,
  onChange,
  size = 'md',
}: {
  name: string;
  legend: string;
  value: T | null;
  options: readonly (readonly [T, string])[];
  onChange: (v: T) => void;
  size?: 'md' | 'lg';
}) {
  return (
    <fieldset>
      <legend className="sr-only">{legend}</legend>
      <div className="grid gap-1 rounded-xl bg-surface-2 p-1" style={{ gridTemplateColumns: `repeat(${options.length}, minmax(0, 1fr))` }}>
        {options.map(([v, label]) => (
          <label
            key={String(v)}
            className={`relative grid cursor-pointer place-items-center rounded-lg px-1 text-center font-semibold has-[:focus-visible]:outline-3 has-[:focus-visible]:outline-accent ${size === 'lg' ? 'min-h-12 text-base' : 'min-h-10 text-[0.9375rem]'} ${value === v ? 'bg-surface text-fg shadow-sm dark:bg-accent-soft' : 'text-muted'}`}
          >
            <input type="radio" name={name} value={String(v)} checked={value === v} onChange={() => onChange(v)} className="absolute inset-0 cursor-pointer opacity-0" />
            {label}
          </label>
        ))}
      </div>
    </fieldset>
  );
}
