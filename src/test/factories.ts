import type { Task } from '../domain/schema';

export const taskDraft = (id: string, over: Partial<Task> = {}) => ({
  id,
  title: 'Zadanie',
  notes: null,
  area: 'praca' as const,
  project: null,
  due_date: null,
  planned_for: null,
  estimate_min: null,
  status: 'open' as const,
  done_at: null,
  postpone_count: 0,
  goal_id: null,
  ...over,
});
