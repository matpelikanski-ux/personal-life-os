import { getDb } from '../db/local';
import { save, softDelete } from '../db/repo';
import type { Area, Task } from '../domain/schema';
import { uuidv7 } from '../domain/ids';
import { clock } from '../lib/clock';
import { scheduleSync } from '../sync/service';

export interface NewTask {
  title: string;
  area: Area;
  planned_for: string | null;
  estimate_min: number | null;
}

export async function addTask(input: NewTask): Promise<Task> {
  const row = await save(getDb(), 'tasks', {
    id: uuidv7(),
    title: input.title,
    notes: null,
    area: input.area,
    project: null,
    due_date: null,
    planned_for: input.planned_for,
    estimate_min: input.estimate_min,
    status: 'open',
    done_at: null,
    postpone_count: 0,
    goal_id: null,
  });
  scheduleSync();
  return row;
}

export async function setTaskDone(task: Task, done: boolean): Promise<void> {
  await save(getDb(), 'tasks', {
    ...task,
    status: done ? 'done' : 'open',
    done_at: done ? clock.now().toISOString() : null,
  });
  scheduleSync();
}

export async function deleteTask(id: string): Promise<void> {
  await softDelete(getDb(), 'tasks', id);
  scheduleSync();
}
