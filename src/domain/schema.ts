import { z } from 'zod';
import { isValidDate } from './dates';

/** Obszary życia — identyczna lista jak w CHECK w bazie. */
export const AREAS = ['praca', 'biznes', 'pilka', 'rodzina', 'zdrowie', 'rozwoj', 'dom', 'finanse', 'inne'] as const;
export const AREA_LABELS: Record<Area, string> = {
  praca: 'Praca',
  biznes: 'Biznes / PFG',
  pilka: 'Piłka nożna',
  rodzina: 'Rodzina',
  zdrowie: 'Zdrowie',
  rozwoj: 'Rozwój',
  dom: 'Dom',
  finanse: 'Finanse',
  inne: 'Inne',
};
export type Area = (typeof AREAS)[number];

const dateStr = z.string().refine(isValidDate, 'Nieprawidłowa data (RRRR-MM-DD)');
const isoTs = z.iso.datetime({ offset: true });
/** Godzina GG:MM. Postgres zwraca typ time jako GG:MM:SS, więc sekundy są akceptowane i obcinane. */
const timeStr = z
  .string()
  .regex(/^([01]\d|2[0-3]):[0-5]\d(:[0-5]\d)?$/, 'Format GG:MM')
  .transform((v) => v.slice(0, 5));
const id = z.string().min(1).max(64);

/** Kolumny wspólne dla każdego rekordu synchronizowanego. */
const base = {
  id,
  updated_at: isoTs,
  deleted_at: isoTs.nullable(),
};

export const profileSchema = z.object({
  ...base,
  id: z.literal('profile'),
  work_start: timeStr.nullable(),
  work_end: timeStr.nullable(),
  sleep_start: timeStr.nullable(),
  sleep_end: timeStr.nullable(),
  buffer_pct: z.number().int().min(0).max(50),
  morning_time: timeStr.nullable(),
  evening_time: timeStr.nullable(),
  weekly_review_dow: z.number().int().min(1).max(7),
});

export const goalSchema = z.object({
  ...base,
  title: z.string().trim().min(1).max(200),
  metric: z.string().max(200).nullable(),
  quarter: z.string().regex(/^\d{4}-Q[1-4]$/),
  status: z.enum(['active', 'done', 'dropped']),
  progress: z.number().int().min(0).max(100),
});

export const taskSchema = z.object({
  ...base,
  title: z.string().trim().min(1, 'Tytuł jest wymagany').max(500),
  notes: z.string().max(5000).nullable(),
  area: z.enum(AREAS),
  project: z.string().trim().max(100).nullable(),
  due_date: dateStr.nullable(),
  planned_for: dateStr.nullable(),
  estimate_min: z.number().int().min(0).max(1440).nullable(),
  status: z.enum(['open', 'done', 'cancelled']),
  done_at: isoTs.nullable(),
  postpone_count: z.number().int().min(0),
  goal_id: id.nullable(),
});

export const habitSchema = z.object({
  ...base,
  name: z.string().trim().min(1).max(200),
  area: z.enum(AREAS),
  full_version: z.string().max(300).nullable(),
  min_version: z.string().max(300).nullable(),
  days_mask: z.number().int().min(1).max(127),
  goal_id: id.nullable(),
  sort_order: z.number().int(),
  /** Początek testu Shugyō (100 dni bez przerwy); null = brak wyzwania. Starsze rekordy nie mają tego pola. */
  shugyo_start: dateStr.nullable().default(null),
});

export const habitLogSchema = z
  .object({
    ...base,
    habit_id: id,
    date: dateStr,
    status: z.enum(['full', 'minimal', 'rest', 'skipped']),
  })
  .refine((r) => r.id === `${r.habit_id}_${r.date}`, 'Id wpisu nawyku musi mieć postać <habit_id>_<data>');

export const daySchema = z
  .object({
    ...base,
    date: dateStr,
    mode: z.enum(['normal', 'limited', 'recovery']),
    priorities: z.array(id).max(3),
    one_percent: z.string().max(300).nullable(),
    one_percent_done: z.boolean(),
    energy: z.number().int().min(1).max(5).nullable(),
    reflection_good: z.string().max(2000).nullable(),
    reflection_change: z.string().max(2000).nullable(),
    closed_at: isoTs.nullable(),
    score: z.number().int().min(0).max(100).nullable(),
  })
  .refine((r) => r.id === r.date, 'Id dnia musi być równe dacie');

export const SCHEMAS = {
  profiles: profileSchema,
  goals: goalSchema,
  tasks: taskSchema,
  habits: habitSchema,
  habit_logs: habitLogSchema,
  days: daySchema,
} as const;

export type TableName = keyof typeof SCHEMAS;
export const TABLES = Object.keys(SCHEMAS) as TableName[];

export type Profile = z.infer<typeof profileSchema>;
export type Goal = z.infer<typeof goalSchema>;
export type Task = z.infer<typeof taskSchema>;
export type Habit = z.infer<typeof habitSchema>;
export type HabitLog = z.infer<typeof habitLogSchema>;
export type Day = z.infer<typeof daySchema>;
export interface RowTypes {
  profiles: Profile;
  goals: Goal;
  tasks: Task;
  habits: Habit;
  habit_logs: HabitLog;
  days: Day;
}
export type AnyRow = RowTypes[TableName];
