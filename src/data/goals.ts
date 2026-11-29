import { getDb } from '../db/local';
import { save, softDelete } from '../db/repo';
import { uuidv7 } from '../domain/ids';
import type { Goal } from '../domain/schema';
import { scheduleSync } from '../sync/service';

export const MAX_GOALS = 3;

export async function addGoal(quarter: string, title: string, metric: string | null): Promise<Goal | null> {
  const db = getDb();
  const active = await db.goals.filter((g) => g.deleted_at === null && g.quarter === quarter && g.status === 'active').count();
  if (active >= MAX_GOALS) return null;
  const row = await save(db, 'goals', { id: uuidv7(), title, metric, quarter, status: 'active', progress: 0 });
  scheduleSync();
  return row;
}

export async function updateGoal(goal: Goal, patch: Partial<Pick<Goal, 'title' | 'metric' | 'status' | 'progress'>>): Promise<void> {
  await save(getDb(), 'goals', { ...goal, ...patch });
  scheduleSync();
}

export async function deleteGoal(id: string): Promise<void> {
  await softDelete(getDb(), 'goals', id);
  scheduleSync();
}
