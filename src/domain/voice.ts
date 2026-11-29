import { isoWeekday, shiftDate } from './dates';
import type { DayMode, HabitStatus } from './daily';
import { AREAS, type Area } from './schema';

/**
 * Komendy głosowe po polsku — proste reguły, bez AI. Tekst z rozpoznawania mowy zamieniamy na intencję,
 * a dopiero aplikacja dopasowuje ją do zadań i nawyków i prosi o potwierdzenie.
 */
export type VoiceIntent =
  | { kind: 'add-task'; title: string; date: string | null; area: Area; minutes: number | null }
  | { kind: 'add-habit'; name: string }
  | { kind: 'done'; target: string }
  | { kind: 'undone'; target: string }
  | { kind: 'delete'; target: string }
  | { kind: 'postpone'; target: string; date: string }
  | { kind: 'habit'; target: string; status: HabitStatus }
  | { kind: 'mode'; mode: DayMode }
  | { kind: 'confirm' }
  | { kind: 'cancel' }
  | { kind: 'unknown'; text: string };

/** Małe litery, bez polskich znaków i interpunkcji, pojedyncze spacje. */
export const normalize = (s: string): string =>
  s
    .toLowerCase()
    .replace(/ł/g, 'l')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^\p{L}\p{N}\s:]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();

/** Tekst w dwóch równoległych postaciach o tej samej długości: `f` do reguł (bez znaków), `r` oryginał do tytułów. */
interface Pair {
  f: string;
  r: string;
}
const foldChar = (c: string): string => {
  const l = c.toLowerCase();
  if (l === 'ł') return 'l';
  return l.normalize('NFD').replace(/[\u0300-\u036f]/g, '').charAt(0) || ' ';
};
function pairOf(raw: string): Pair {
  const r = raw.replace(/[^\p{L}\p{N}\s:]/gu, ' ').replace(/\s+/g, ' ').trim();
  return { r, f: [...r].map(foldChar).join('') };
}
/** Wycina fragment [from, to) z obu postaci i porządkuje spacje. */
function cut(p: Pair, from: number, to: number): Pair {
  const tidy = (x: string) => x.replace(/\s+/g, ' ').trim();
  return { f: tidy(p.f.slice(0, from) + ' ' + p.f.slice(to)), r: tidy(p.r.slice(0, from) + ' ' + p.r.slice(to)) };
}
const tail = (p: Pair, from: number): Pair => ({ f: p.f.slice(from).trim(), r: p.r.slice(from).trim() });

const WEEKDAYS: [RegExp, number][] = [
  [/poniedzialek/, 1],
  [/wtorek/, 2],
  [/srode|sroda/, 3],
  [/czwartek/, 4],
  [/piatek/, 5],
  [/sobote|sobota/, 6],
  [/niedziele|niedziela/, 7],
];

/** Wyłuskuje termin z końca/środka frazy: „na dziś”, „na jutro”, „na pojutrze”, „na piątek”. */
function takeDate(text: Pair, today: string): { rest: Pair; date: string | null } {
  const m = /\b(?:na |w )?(dzis|dzisiaj|jutro|pojutrze|poniedzialek|wtorek|srode|sroda|czwartek|piatek|sobote|sobota|niedziele|niedziela)\b/.exec(text.f);
  if (!m) return { rest: text, date: null };
  const word = m[1]!;
  let date: string;
  if (word === 'dzis' || word === 'dzisiaj') date = today;
  else if (word === 'jutro') date = shiftDate(today, 1);
  else if (word === 'pojutrze') date = shiftDate(today, 2);
  else {
    const target = WEEKDAYS.find(([re]) => re.test(word))![1];
    const diff = (target - isoWeekday(today) + 7) % 7 || 7;
    date = shiftDate(today, diff);
  }
  return { rest: cut(text, m.index, m.index + m[0].length), date };
}

const AREA_WORDS: [RegExp, Area][] = [
  [/\b(?:w |do )?(?:pracy|praca)\b/, 'praca'],
  [/\b(?:w |do )?(?:biznes|biznesu|pfg)\b/, 'biznes'],
  [/\b(?:pilka|pilki|trening u\d+)\b/, 'pilka'],
  [/\b(?:w )?(?:domu|dom)\b/, 'dom'],
  [/\b(?:rodzina|rodziny)\b/, 'rodzina'],
  [/\b(?:zdrowie|zdrowia)\b/, 'zdrowie'],
  [/\b(?:finanse|finansow)\b/, 'finanse'],
  [/\b(?:rozwoj|rozwoju)\b/, 'rozwoj'],
];

/** „obszar praca” na końcu frazy ustawia obszar zadania i jest usuwany z tytułu. */
function takeArea(text: Pair): { rest: Pair; area: Area } {
  const m = /\bobszar (\w+)$/.exec(text.f);
  if (m) {
    const hit = AREA_WORDS.find(([re]) => re.test(m[1]!)) ?? (AREAS.includes(m[1] as Area) ? [null, m[1] as Area] : null);
    if (hit) return { rest: cut(text, m.index, text.f.length), area: hit[1] };
  }
  return { rest: text, area: 'inne' };
}

function takeMinutes(text: Pair): { rest: Pair; minutes: number | null } {
  const m = /\b(\d{1,3}) ?(?:min|minut|minuty)\b/.exec(text.f) ?? /\b(godzine|pol godziny)\b/.exec(text.f);
  if (!m) return { rest: text, minutes: null };
  const minutes = m[1] === 'godzine' ? 60 : m[1] === 'pol godziny' ? 30 : Number(m[1]);
  return { rest: cut(text, m.index, m.index + m[0].length), minutes };
}

const STATUS_WORDS: [RegExp, HabitStatus][] = [
  [/\b(?:pelne|pelna|pelna wersja|pelnie|calosc)$/, 'full'],
  [/\b(?:minimum|minimalne|minimalna)$/, 'minimal'],
  [/\b(?:odpoczynek|wolne)$/, 'rest'],
  [/\b(?:pominiete|pominiety|pomijam)$/, 'skipped'],
];

export function parseVoice(raw: string, today: string): VoiceIntent {
  const pair = pairOf(raw);
  const text = pair.f;
  if (!text) return { kind: 'unknown', text: raw };
  if (/^(tak|potwierdz|potwierdzam|zatwierdz|ok|okej|dobrze|zgadza sie)$/.test(text)) return { kind: 'confirm' };
  if (/^(nie|anuluj|anulowac|stop|cofnij|nie trzeba)$/.test(text)) return { kind: 'cancel' };

  const mode = /^(?:tryb|dzien) (normalny|ograniczony|regeneracja|regeneracji)$/.exec(text);
  if (mode) return { kind: 'mode', mode: mode[1] === 'normalny' ? 'normal' : mode[1] === 'ograniczony' ? 'limited' : 'recovery' };

  let m = /^dodaj nawyk (.+)$/.exec(text);
  if (m) return { kind: 'add-habit', name: capitalize(tail(pair, m.index + m[0].length - m[1]!.length).r) };

  m = /^(?:dodaj|zapisz|nowe)(?: zadanie)? (.+)$/.exec(text);
  if (m) {
    const a = takeArea(tail(pair, m[0].length - m[1]!.length));
    const d = takeDate(a.rest, today);
    const t = takeMinutes(d.rest);
    const lead = /^(?:zeby|aby) /.exec(t.rest.f);
    const title = lead ? t.rest.r.slice(lead[0].length) : t.rest.r;
    if (title) return { kind: 'add-task', title: capitalize(title), date: d.date, area: a.area, minutes: t.minutes };
  }

  m = /^(?:przenies|przesun) (.+)$/.exec(text);
  if (m) {
    const d = takeDate(tail(pair, m[0].length - m[1]!.length), today);
    return { kind: 'postpone', target: d.rest.f, date: d.date ?? shiftDate(today, 1) };
  }

  m = /^(?:usun|skasuj|wyrzuc)(?: zadanie)? (.+)$/.exec(text);
  if (m) return { kind: 'delete', target: m[1]! };

  m = /^(?:odznacz|niezrobione|nie zrobione|cofnij) (.+)$/.exec(text);
  if (m) return { kind: 'undone', target: m[1]! };

  m = /^(?:nawyk )?(.+?) (pelne|pelna|pelna wersja|pelnie|calosc|minimum|minimalne|minimalna|odpoczynek|wolne|pominiete|pominiety|pomijam)$/.exec(text);
  if (m) {
    const status = STATUS_WORDS.find(([re]) => re.test(m![2]!))![1];
    return { kind: 'habit', target: m[1]!, status };
  }

  m = /^(?:zrobione|zrobilem|zrobilam|gotowe|odhacz|zaliczone|wykonane|skonczone|skonczylem|skonczylam) (.+)$/.exec(text) ?? /^(.+) (?:zrobione|gotowe|zaliczone|wykonane)$/.exec(text);
  if (m) return { kind: 'done', target: m[1]! };

  return { kind: 'unknown', text: raw };
}

const capitalize = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/**
 * Dopasowanie wypowiedzianej nazwy do listy (zadania, nawyki): bez polskich znaków i wielkości liter.
 * Zwraca jedyny najlepszy wynik albo null, gdy brak lub niejednoznaczne.
 */
export function bestMatch<T>(target: string, items: readonly T[], name: (t: T) => string): { item: T | null; candidates: T[] } {
  const q = normalize(target);
  if (!q) return { item: null, candidates: [] };
  const qWords = q.split(' ');
  const scored = items
    .map((it) => {
      const n = normalize(name(it));
      let score = 0;
      if (n === q) score = 100;
      else if (n.startsWith(q) || q.startsWith(n)) score = 80;
      else if (n.includes(q)) score = 60;
      else {
        const words = n.split(' ');
        const hits = qWords.filter((w) => w.length > 2 && words.some((x) => x.startsWith(w.slice(0, Math.max(3, w.length - 2))))).length;
        score = hits ? Math.round((hits / Math.max(qWords.length, words.length)) * 50) : 0;
      }
      return { it, score };
    })
    .filter((x) => x.score >= 25)
    .sort((a, b) => b.score - a.score);
  if (!scored.length) return { item: null, candidates: [] };
  const top = scored.filter((x) => x.score === scored[0]!.score);
  return { item: top.length === 1 ? top[0]!.it : null, candidates: top.map((x) => x.it) };
}
