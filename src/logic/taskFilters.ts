import type { Priority, Task, TaskTab } from '../types/task';

export const MAX_TITLE_LENGTH = 120;

const PRIORITY_WEIGHT: Record<Priority, number> = {
  HIGH: 0,
  MEDIUM: 1,
  LOW: 2,
};

export function startOfLocalDay(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate(), 0, 0, 0, 0);
}

export function endOfLocalDay(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate(), 23, 59, 59, 999);
}

export function localDateKey(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function isTaskOverdue(task: Task, now: Date = new Date()): boolean {
  if (task.is_completed || task.is_deleted || !task.due_at) return false;
  const due = new Date(task.due_at);
  if (Number.isNaN(due.getTime())) return false;
  return due.getTime() < now.getTime();
}

export function classifyTaskTab(task: Task, now: Date = new Date()): TaskTab {
  if (task.is_completed) return 'SELESAI';

  if (!task.due_at) {
    // Tasks without a due date appear in HARI INI so they are never hidden
    return 'HARI_INI';
  }

  const due = new Date(task.due_at);
  if (Number.isNaN(due.getTime())) return 'HARI_INI';

  if (due.getTime() < now.getTime()) {
    return 'TERLEWAT';
  }

  const todayEnd = endOfLocalDay(now);
  if (due.getTime() <= todayEnd.getTime()) {
    return 'HARI_INI';
  }

  return 'MENDATANG';
}

export function sortTasksForTab(tasks: Task[], tab: TaskTab): Task[] {
  return [...tasks].sort((a, b) => {
    if (tab === 'SELESAI') {
      const aTime = new Date(a.completed_at ?? a.updated_at).getTime();
      const bTime = new Date(b.completed_at ?? b.updated_at).getTime();
      return bTime - aTime;
    }

    const dueA = a.due_at ? new Date(a.due_at).getTime() : Number.MAX_SAFE_INTEGER;
    const dueB = b.due_at ? new Date(b.due_at).getTime() : Number.MAX_SAFE_INTEGER;
    if (dueA !== dueB) return dueA - dueB;

    const prioDiff = PRIORITY_WEIGHT[a.priority] - PRIORITY_WEIGHT[b.priority];
    if (prioDiff !== 0) return prioDiff;

    return a.title.localeCompare(b.title);
  });
}

export function filterTasksByTab(tasks: Task[], tab: TaskTab, now: Date = new Date()): Task[] {
  const active = tasks.filter((t) => !t.is_deleted && classifyTaskTab(t, now) === tab);
  return sortTasksForTab(active, tab);
}

export function countTasksByTab(tasks: Task[], now: Date = new Date()): Record<TaskTab, number> {
  const counts: Record<TaskTab, number> = {
    HARI_INI: 0,
    MENDATANG: 0,
    TERLEWAT: 0,
    SELESAI: 0,
  };

  for (const task of tasks) {
    if (task.is_deleted) continue;
    counts[classifyTaskTab(task, now)] += 1;
  }

  return counts;
}

export interface DailyProgress {
  completedToday: number;
  totalToday: number;
  percent: number;
  streakDays: number;
}

/**
 * Computes today's X/Y progress and consecutive-day completion streak.
 * - totalToday: non-deleted tasks due today OR completed today OR undated active tasks
 * - completedToday: subset of totalToday that are completed
 * - streakDays: consecutive local calendar days ending today (or yesterday if nothing done today yet)
 *   on which at least one task was completed.
 */
export function computeDailyProgress(tasks: Task[], now: Date = new Date()): DailyProgress {
  const todayStart = startOfLocalDay(now).getTime();
  const todayEnd = endOfLocalDay(now).getTime();
  const todayKey = localDateKey(now);

  let totalToday = 0;
  let completedToday = 0;
  const completedDayKeys = new Set<string>();

  for (const task of tasks) {
    if (task.is_deleted) continue;

    if (task.is_completed) {
      const doneDate = new Date(task.completed_at ?? task.updated_at);
      if (!Number.isNaN(doneDate.getTime())) {
        completedDayKeys.add(localDateKey(doneDate));
      }
    }

    const dueTime = task.due_at ? new Date(task.due_at).getTime() : null;
    const isDueToday = dueTime !== null && dueTime >= todayStart && dueTime <= todayEnd;
    const isCompletedToday =
      task.is_completed &&
      localDateKey(new Date(task.completed_at ?? task.updated_at)) === todayKey;
    const isUndatedActive = !task.is_completed && task.due_at === null;

    if (isDueToday || isCompletedToday || isUndatedActive) {
      totalToday += 1;
      if (task.is_completed) {
        completedToday += 1;
      }
    }
  }

  // Compute streak: start from today if completed today, otherwise yesterday
  let streakDays = 0;
  const cursor = startOfLocalDay(now);
  if (!completedDayKeys.has(localDateKey(cursor))) {
    cursor.setDate(cursor.getDate() - 1);
  }

  while (completedDayKeys.has(localDateKey(cursor))) {
    streakDays += 1;
    cursor.setDate(cursor.getDate() - 1);
  }

  const percent = totalToday === 0 ? 0 : Math.round((completedToday / totalToday) * 100);
  return { completedToday, totalToday, percent, streakDays };
}

export function validateTaskTitle(rawTitle: string): { ok: true; title: string } | { ok: false; error: string } {
  const title = rawTitle.trim();
  if (!title) {
    return { ok: false, error: 'Judul tugas tidak boleh kosong.' };
  }
  if (title.length > MAX_TITLE_LENGTH) {
    return { ok: false, error: `Judul maksimal ${MAX_TITLE_LENGTH} karakter.` };
  }
  return { ok: true, title };
}
