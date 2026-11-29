import { shiftDate, isValidDate } from './dates';
import { AREA_LABELS, AREAS, type Area } from './schema';

export interface ParsedTask {
  title: string;
  area: Area | null;
  planned_for: string | null;
  estimate_min: number | null;
}

export interface ParseResult {
  items: ParsedTask[];
  format: 'json' | 'lista' | null;
  error: string | null;
}

export const MAX_IMPORT = 200;

const fold = (s: string) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/ł/g, 'l').trim();

const AREA_ALIASES: Record<string, Area> = Object.fromEntries([
  ...AREAS.map((a) => [fold(a), a] as const),
  ...AREAS.map((a) => [fold(AREA_LABELS[a]), a] as const),
  ['work', 'praca'],
  ['business', 'biznes'],
  ['pfg', 'biznes'],
  ['football', 'pilka'],
  ['pilka nozna', 'pilka'],
  ['family', 'rodzina'],
  ['health', 'zdrowie'],
  ['sport', 'zdrowie'],
  ['growth', 'rozwoj'],
  ['learning', 'rozwoj'],
  ['home', 'dom'],
  ['finance', 'finanse'],
  ['other', 'inne'],
]);

export const parseArea = (v: unknown): Area | null => (typeof v === 'string' ? (AREA_ALIASES[fold(v)] ?? null) : null);

/** „30”, „30 min”, „1h”, „1,5 h”, „1 h 15 min” → minuty (0–1440). */
export function parseMinutes(v: unknown): number | null {
  if (typeof v === 'number') return Number.isFinite(v) && v >= 0 && v <= 1440 ? Math.round(v) : null;
  if (typeof v !== 'string') return null;
  const s = fold(v).replace(',', '.');
  const h = s.match(/(\d+(?:\.\d+)?)\s*(h|godz)/);
  const m = s.match(/(\d+)\s*(m|min)/);
  let total = (h ? Number(h[1]) * 60 : 0) + (m ? Number(m[1]) : 0);
  if (!h && !m && /^\d+$/.test(s)) total = Number(s);
  return total > 0 && total <= 1440 ? Math.round(total) : null;
}

export function parseDate(v: unknown, today: string): string | null {
  if (typeof v !== 'string') return null;
  const s = fold(v);
  if (['dzis', 'today', 'dzisiaj'].includes(s)) return today;
  if (['jutro', 'tomorrow'].includes(s)) return shiftDate(today, 1);
  const iso = s.slice(0, 10);
  return isValidDate(iso) ? iso : null;
}

function fromObject(o: Record<string, unknown>, today: string): ParsedTask | null {
  const pick = (...keys: string[]) => keys.map((k) => o[k]).find((v) => v !== undefined && v !== null && v !== '');
  const title = pick('title', 'tytul', 'tytuł', 'name', 'nazwa', 'task', 'zadanie', 'text');
  if (typeof title !== 'string' || !title.trim()) return null;
  return {
    title: title.trim().slice(0, 500),
    area: parseArea(pick('area', 'obszar', 'category', 'kategoria')),
    planned_for: parseDate(pick('planned_for', 'date', 'data', 'termin', 'due', 'due_date', 'kiedy'), today),
    estimate_min: parseMinutes(pick('estimate_min', 'estimate', 'minutes', 'minuty', 'czas', 'duration')),
  };
}

function fromLine(raw: string): ParsedTask {
  let title = raw;
  let estimate_min: number | null = null;
  let area: Area | null = null;
  const est = title.match(/\((\s*\d[^)]*?(?:min|h|godz)[^)]*)\)/i);
  if (est) {
    estimate_min = parseMinutes(est[1]);
    title = title.replace(est[0], '');
  }
  const tag = title.match(/#([\p{L}]+)/u);
  if (tag && parseArea(tag[1])) {
    area = parseArea(tag[1]);
    title = title.replace(tag[0], '');
  }
  return { title: title.replace(/\*\*|__/g, '').replace(/\s+/g, ' ').trim().slice(0, 500), area, planned_for: null, estimate_min };
}

/** Rozpoznaje listę zadań wklejoną z Claude/ChatGPT: JSON (tablica lub {tasks: [...]}) albo lista Markdown. */
export function parseTaskList(text: string, today: string): ParseResult {
  const body = text.replace(/```(?:json|markdown|md)?/gi, '').trim();
  if (!body) return { items: [], format: null, error: 'Wklej listę zadań.' };

  if (/^[[{]/.test(body)) {
    let data: unknown;
    try {
      data = JSON.parse(body);
    } catch {
      return { items: [], format: 'json', error: 'To wygląda na JSON, ale ma błąd składni. Poproś AI o poprawny JSON albo wklej zwykłą listę.' };
    }
    const obj = data as Record<string, unknown>;
    const list = Array.isArray(data) ? data : Array.isArray(obj.tasks) ? obj.tasks : Array.isArray(obj.zadania) ? obj.zadania : null;
    if (!list) return { items: [], format: 'json', error: 'Nie znalazłem listy zadań (oczekuję tablicy albo pola „tasks”).' };
    const items = list
      .map((x) => (typeof x === 'string' ? fromLine(x) : x && typeof x === 'object' ? fromObject(x as Record<string, unknown>, today) : null))
      .filter((x): x is ParsedTask => !!x && !!x.title);
    return finish(items, 'json');
  }

  const lines = body.split(/\r?\n/);
  const marker = /^\s*(?:[-*+•]|\d+[.)])\s+(?:\[( |x|X)\]\s*)?(.*)$/;
  const hasMarkers = lines.some((l) => marker.test(l));
  const items: ParsedTask[] = [];
  for (const line of lines) {
    if (!line.trim() || /^\s*#/.test(line)) continue;
    const m = line.match(marker);
    if (hasMarkers && !m) continue;
    if (m && m[1]?.toLowerCase() === 'x') continue; // zadanie już odhaczone
    const t = fromLine(m ? m[2]! : line);
    if (t.title) items.push(t);
  }
  return finish(items, 'lista');
}

function finish(items: ParsedTask[], format: 'json' | 'lista'): ParseResult {
  if (!items.length) return { items, format, error: 'Nie znalazłem żadnych zadań.' };
  if (items.length > MAX_IMPORT) return { items: items.slice(0, MAX_IMPORT), format, error: `Wczytano pierwsze ${MAX_IMPORT} zadań.` };
  return { items, format, error: null };
}

export const AI_PROMPT =
  'Wypisz moje zadania jako JSON: tablica obiektów {"title": "...", "area": "praca|biznes|pilka|rodzina|zdrowie|rozwoj|dom|finanse|inne", "date": "dzis|jutro|RRRR-MM-DD", "estimate_min": liczba}. Pola inne niż title są opcjonalne. Nie dodawaj danych wrażliwych.';
