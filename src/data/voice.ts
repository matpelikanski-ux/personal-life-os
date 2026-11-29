import { getDb } from '../db/local';
import { MODE_LABELS, STATUS_LABELS } from '../domain/daily';
import { AREA_LABELS } from '../domain/schema';
import { bestMatch, type VoiceIntent } from '../domain/voice';
import { addHabit, setHabitStatus, updateDay } from './daily';
import { addTask, deleteTask, postponeTask, setTaskDone } from './tasks';

/** Akcja gotowa do potwierdzenia: opis po polsku i funkcja wykonująca zmianę. */
export interface VoiceAction {
  description: string;
  danger?: boolean;
  run: () => Promise<void>;
}

const dateFmt = new Intl.DateTimeFormat('pl-PL', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'Europe/Warsaw' });
const when = (date: string | null, today: string) =>
  date === null ? 'bez terminu' : date === today ? 'na dziś' : `na ${dateFmt.format(new Date(`${date}T12:00:00Z`))}`;

const ambiguous = (what: string, target: string, names: string[]) =>
  names.length ? `Pasuje kilka ${what}: ${names.map((n) => `„${n}”`).join(', ')}. Powiedz dokładniej.` : `Nie znalazłem ${what === 'zadań' ? 'zadania' : 'nawyku'} „${target}”.`;

/** Zamienia intencję na akcję (z dopasowaniem do zadań i nawyków) albo zwraca komunikat błędu. */
export async function resolveIntent(intent: VoiceIntent, today: string): Promise<VoiceAction | string> {
  const db = getDb();
  const tasks = () => db.tasks.filter((t) => t.deleted_at === null).toArray();
  const habits = () => db.habits.filter((h) => h.deleted_at === null).toArray();

  switch (intent.kind) {
    case 'add-task':
      return {
        description: `Dodać zadanie „${intent.title}” ${when(intent.date, today)}${intent.minutes ? `, ${intent.minutes} min` : ''}, obszar ${AREA_LABELS[intent.area]}?`,
        run: async () => void (await addTask({ title: intent.title, area: intent.area, planned_for: intent.date, estimate_min: intent.minutes })),
      };
    case 'add-habit':
      return {
        description: `Dodać nawyk „${intent.name}” (codziennie)?`,
        run: async () => void (await addHabit({ name: intent.name, area: 'zdrowie', full_version: null, min_version: null, days_mask: 127 })),
      };
    case 'done': {
      // najpierw nawyki (np. „zrobione czytanie”), potem otwarte zadania
      const h = bestMatch(intent.target, await habits(), (x) => x.name);
      if (h.item) {
        const habit = h.item;
        return { description: `Zaznaczyć nawyk „${habit.name}” jako ${STATUS_LABELS.full.toLowerCase()} dziś?`, run: () => setHabitStatus(habit.id, today, 'full') };
      }
      const t = bestMatch(intent.target, (await tasks()).filter((x) => x.status === 'open'), (x) => x.title);
      if (!t.item) return ambiguous('zadań', intent.target, t.candidates.map((x) => x.title));
      const task = t.item;
      return { description: `Oznaczyć „${task.title}” jako zrobione?`, run: () => setTaskDone(task, true) };
    }
    case 'undone': {
      const t = bestMatch(intent.target, (await tasks()).filter((x) => x.status === 'done'), (x) => x.title);
      if (!t.item) return ambiguous('zadań', intent.target, t.candidates.map((x) => x.title));
      const task = t.item;
      return { description: `Przywrócić „${task.title}” jako niezrobione?`, run: () => setTaskDone(task, false) };
    }
    case 'delete': {
      const t = bestMatch(intent.target, await tasks(), (x) => x.title);
      if (!t.item) return ambiguous('zadań', intent.target, t.candidates.map((x) => x.title));
      const task = t.item;
      return { description: `Usunąć zadanie „${task.title}”?`, danger: true, run: () => deleteTask(task.id) };
    }
    case 'postpone': {
      const t = bestMatch(intent.target, (await tasks()).filter((x) => x.status === 'open'), (x) => x.title);
      if (!t.item) return ambiguous('zadań', intent.target, t.candidates.map((x) => x.title));
      const task = t.item;
      return { description: `Przenieść „${task.title}” ${when(intent.date, today)}?`, run: () => postponeTask(task, intent.date) };
    }
    case 'habit': {
      const h = bestMatch(intent.target, await habits(), (x) => x.name);
      if (!h.item) return ambiguous('nawyków', intent.target, h.candidates.map((x) => x.name));
      const habit = h.item;
      return { description: `Nawyk „${habit.name}” dziś: ${STATUS_LABELS[intent.status].toLowerCase()}?`, run: () => setHabitStatus(habit.id, today, intent.status) };
    }
    case 'mode':
      return { description: `Ustawić tryb dnia: ${MODE_LABELS[intent.mode].toLowerCase()}?`, run: async () => void (await updateDay(today, { mode: intent.mode })) };
    case 'confirm':
    case 'cancel':
      return 'Najpierw powiedz polecenie, np. „dodaj zadanie raport na jutro”.';
    case 'unknown':
      return `Nie rozumiem: „${intent.text}”.`;
  }
}

export const VOICE_EXAMPLES = [
  'dodaj zadanie oferta PFG na jutro',
  'dodaj zadanie raport 30 minut obszar praca',
  'zrobione trening',
  'czytanie minimum',
  'przenieś spacer na piątek',
  'usuń spacer',
  'dodaj nawyk zimny prysznic',
  'tryb ograniczony',
];
