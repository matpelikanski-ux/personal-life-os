import { useState } from 'react';
import { addTask } from '../data/tasks';
import { localDate, shiftDate } from '../domain/dates';
import { AI_PROMPT, parseTaskList, type ParsedTask } from '../domain/importTasks';
import { AREA_LABELS, AREAS, type Area } from '../domain/schema';
import { Button, inputClass, labelClass } from '../ui/controls';

/** Import listy zadań wklejonej z Claude/ChatGPT: podgląd, wybór i dopiero potem zapis. */
export function ImportPanel() {
  const today = localDate();
  const [text, setText] = useState('');
  const [items, setItems] = useState<(ParsedTask & { on: boolean })[] | null>(null);
  const [msg, setMsg] = useState<{ kind: 'error' | 'info'; text: string } | null>(null);
  const [area, setArea] = useState<Area>('inne');
  const [when, setWhen] = useState<'none' | 'today' | 'tomorrow'>('none');
  const [busy, setBusy] = useState(false);

  function preview() {
    const r = parseTaskList(text, today);
    setItems(r.items.length ? r.items.map((i) => ({ ...i, on: true })) : null);
    setMsg(r.error ? { kind: 'error', text: r.error } : null);
  }

  async function save() {
    if (!items) return;
    setBusy(true);
    const chosen = items.filter((i) => i.on);
    const fallbackDate = when === 'today' ? today : when === 'tomorrow' ? shiftDate(today, 1) : null;
    for (const i of chosen) await addTask({ title: i.title, area: i.area ?? area, planned_for: i.planned_for ?? fallbackDate, estimate_min: i.estimate_min });
    setBusy(false);
    setItems(null);
    setText('');
    setMsg({ kind: 'info', text: `Dodano zadań: ${chosen.length}.` });
  }

  const count = items?.filter((i) => i.on).length ?? 0;

  return (
    <details className="card mt-5 p-4">
      <summary className="cursor-pointer text-base font-bold">Wklej listę z Claude / ChatGPT</summary>
      <div className="mt-3 grid gap-3">
        <p className="text-[0.9375rem] text-muted">
          Wklej JSON albo zwykłą listę punktów. Zobaczysz podgląd i sam zdecydujesz, co dodać. Nic nie jest wysyłane do AI.
        </p>
        <details className="rounded-lg bg-surface-2 px-3 py-2 text-[0.9375rem]">
          <summary className="cursor-pointer font-semibold">Co napisać do AI?</summary>
          <p className="mt-2 select-all break-words font-mono text-sm">{AI_PROMPT}</p>
        </details>
        <label className={labelClass} htmlFor="import-text">Lista zadań</label>
        <textarea id="import-text" rows={6} className={`${inputClass} py-3 font-mono text-sm`} value={text} onChange={(e) => setText(e.target.value)} placeholder={'- Oferta PFG (45 min) #biznes\n- Trening U12'} />
        <Button onClick={preview} disabled={!text.trim()}>Pokaż podgląd</Button>

        {items && (
          <div className="grid gap-3">
            <ul className="grid gap-1" aria-label="Podgląd importu">
              {items.map((i, idx) => (
                <li key={idx} className="flex items-start gap-3 rounded-lg px-2 py-2 hover:bg-surface-2">
                  <input
                    id={`imp-${idx}`}
                    type="checkbox"
                    className="mt-1 h-5 w-5 shrink-0 accent-[var(--accent)]"
                    checked={i.on}
                    onChange={() => setItems(items.map((x, j) => (j === idx ? { ...x, on: !x.on } : x)))}
                  />
                  <label htmlFor={`imp-${idx}`} className="min-w-0 flex-1">
                    <span className="block break-words text-base font-semibold">{i.title}</span>
                    <span className="text-sm text-muted">
                      {i.area ? AREA_LABELS[i.area] : 'obszar domyślny'}
                      {i.planned_for && ` · ${i.planned_for}`}
                      {i.estimate_min !== null && ` · ${i.estimate_min} min`}
                    </span>
                  </label>
                </li>
              ))}
            </ul>
            <div className="grid grid-cols-2 gap-2">
              <div className="grid gap-1">
                <label className="text-sm font-semibold text-muted" htmlFor="import-area">Obszar domyślny</label>
                <select id="import-area" className={inputClass} value={area} onChange={(e) => setArea(e.target.value as Area)}>
                  {AREAS.map((a) => <option key={a} value={a}>{AREA_LABELS[a]}</option>)}
                </select>
              </div>
              <div className="grid gap-1">
                <label className="text-sm font-semibold text-muted" htmlFor="import-when">Termin domyślny</label>
                <select id="import-when" className={inputClass} value={when} onChange={(e) => setWhen(e.target.value as typeof when)}>
                  <option value="none">Bez terminu</option>
                  <option value="today">Dziś</option>
                  <option value="tomorrow">Jutro</option>
                </select>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <Button variant="primary" disabled={!count || busy} onClick={() => void save()}>Dodaj {count} zadań</Button>
              <Button onClick={() => setItems(null)}>Anuluj</Button>
            </div>
          </div>
        )}
        {msg && <p role={msg.kind === 'error' ? 'alert' : 'status'} className={`rounded-lg px-3 py-2 text-[0.9375rem] font-medium ${msg.kind === 'error' ? 'bg-danger-soft text-danger' : 'bg-ok-soft text-ok'}`}>{msg.text}</p>}
      </div>
    </details>
  );
}
