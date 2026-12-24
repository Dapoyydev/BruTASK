import * as Crypto from 'expo-crypto';
import {
  CreateTaskInput,
  DEFAULT_CATEGORY,
  DEFAULT_DURATION_MINUTES,
  DEFAULT_PRIORITY,
  Task,
  UpdateTaskInput,
} from '../types/task';
import {
  CourseSchedule,
  CreateCourseScheduleInput,
  normalizeCourseScheduleInput,
} from '../types/schedule';
import { computeNextOccurrence } from '../logic/rrule';
import { validateTaskTitle } from '../logic/taskFilters';

// shortcut: web preview uses localStorage instead of expo-sqlite WASM (which requires COOP/COEP headers); mobile uses src/db/database.ts
const STORAGE_KEY = 'brutask_tasks_v1';
const SCHEDULE_STORAGE_KEY = 'brutask_course_schedule_v1';

function readAllSchedules(): CourseSchedule[] {
  try {
    const raw = globalThis.localStorage?.getItem(SCHEDULE_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as CourseSchedule[]) : [];
  } catch {
    return [];
  }
}

function writeAllSchedules(schedules: CourseSchedule[]): void {
  try {
    globalThis.localStorage?.setItem(SCHEDULE_STORAGE_KEY, JSON.stringify(schedules));
  } catch {
    // Ignore storage quota errors in restricted webviews
  }
}

function readAll(): Task[] {
  try {
    const raw = globalThis.localStorage?.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as Task[]) : [];
  } catch {
    return [];
  }
}

function writeAll(tasks: Task[]): void {
  try {
    globalThis.localStorage?.setItem(STORAGE_KEY, JSON.stringify(tasks));
  } catch {
    // Ignore storage quota errors in restricted webviews
  }
}

export async function initDatabase(): Promise<void> {
  // No-op on web preview
}

export async function listTasks(): Promise<Task[]> {
  return readAll()
    .filter((t) => !t.is_deleted)
    .sort((a, b) => b.updated_at.localeCompare(a.updated_at));
}

export async function getTaskById(id: string): Promise<Task | null> {
  return readAll().find((t) => t.id === id) ?? null;
}

export async function createTask(input: CreateTaskInput): Promise<Task> {
  const validation = validateTaskTitle(input.title);
  if (!validation.ok) {
    throw new Error(validation.error);
  }

  const now = new Date().toISOString();
  const task: Task = {
    id: Crypto.randomUUID(),
    title: validation.title,
    notes: input.notes?.trim() ? input.notes.trim() : null,
    due_at: input.due_at ?? null,
    duration_minutes:
      input.duration_minutes && input.duration_minutes > 0
        ? Math.round(input.duration_minutes)
        : DEFAULT_DURATION_MINUTES,
    remind_at: input.remind_at ?? null,
    priority: input.priority ?? DEFAULT_PRIORITY,
    category: (input.category?.trim() || DEFAULT_CATEGORY).toUpperCase().slice(0, 24),
    repeat_rule: input.repeat_rule ?? null,
    is_completed: false,
    completed_at: null,
    is_deleted: false,
    sync_enabled: false,
    google_calendar_id: null,
    google_event_id: null,
    etag: null,
    sync_status: 'PENDING_PUSH',
    updated_at: now,
  };

  const all = readAll();
  all.push(task);
  writeAll(all);
  return task;
}

export async function updateTask(id: string, patch: UpdateTaskInput): Promise<Task> {
  const all = readAll();
  const idx = all.findIndex((t) => t.id === id);
  if (idx === -1 || all[idx].is_deleted) {
    throw new Error('Tugas tidak ditemukan.');
  }

  const existing = all[idx];
  let nextTitle = existing.title;
  if (patch.title !== undefined) {
    const validation = validateTaskTitle(patch.title);
    if (!validation.ok) throw new Error(validation.error);
    nextTitle = validation.title;
  }

  const nextCompleted = patch.is_completed !== undefined ? patch.is_completed : existing.is_completed;
  const updated: Task = {
    ...existing,
    title: nextTitle,
    notes:
      patch.notes !== undefined ? (patch.notes?.trim() ? patch.notes.trim() : null) : existing.notes,
    due_at: patch.due_at !== undefined ? patch.due_at : existing.due_at,
    duration_minutes:
      patch.duration_minutes !== undefined && patch.duration_minutes > 0
        ? Math.round(patch.duration_minutes)
        : existing.duration_minutes,
    remind_at: patch.remind_at !== undefined ? patch.remind_at : existing.remind_at,
    priority: patch.priority ?? existing.priority,
    category:
      patch.category !== undefined
        ? (patch.category.trim() || DEFAULT_CATEGORY).toUpperCase().slice(0, 24)
        : existing.category,
    repeat_rule: patch.repeat_rule !== undefined ? patch.repeat_rule : existing.repeat_rule,
    is_completed: nextCompleted,
    completed_at:
      patch.completed_at !== undefined
        ? patch.completed_at
        : patch.is_completed !== undefined
          ? patch.is_completed
            ? new Date().toISOString()
            : null
          : existing.completed_at,
    sync_status: 'PENDING_PUSH',
    updated_at: new Date().toISOString(),
  };

  all[idx] = updated;
  writeAll(all);
  return updated;
}

export async function softDeleteTask(id: string): Promise<void> {
  const all = readAll();
  const idx = all.findIndex((t) => t.id === id);
  if (idx === -1) return;
  all[idx] = {
    ...all[idx],
    is_deleted: true,
    sync_status: 'PENDING_PUSH',
    updated_at: new Date().toISOString(),
  };
  writeAll(all);
}

export async function toggleTaskCompletion(
  id: string
): Promise<{ updated: Task; spawnedNext: Task | null }> {
  const existing = await getTaskById(id);
  if (!existing || existing.is_deleted) {
    throw new Error('Tugas tidak ditemukan.');
  }

  const markingDone = !existing.is_completed;
  const nowIso = new Date().toISOString();
  const updated = await updateTask(id, {
    is_completed: markingDone,
    completed_at: markingDone ? nowIso : null,
  });

  let spawnedNext: Task | null = null;
  if (markingDone && existing.repeat_rule) {
    const baseDue = existing.due_at ?? nowIso;
    const nextDueAt = computeNextOccurrence(baseDue, existing.repeat_rule);

    let nextRemindAt: string | null = null;
    if (existing.remind_at) {
      if (existing.due_at && nextDueAt) {
        const offsetMs = new Date(existing.remind_at).getTime() - new Date(existing.due_at).getTime();
        nextRemindAt = new Date(new Date(nextDueAt).getTime() + offsetMs).toISOString();
      } else {
        nextRemindAt = computeNextOccurrence(existing.remind_at, existing.repeat_rule);
      }
    }

    if (nextDueAt) {
      spawnedNext = await createTask({
        title: existing.title,
        notes: existing.notes,
        due_at: nextDueAt,
        duration_minutes: existing.duration_minutes,
        remind_at: nextRemindAt,
        priority: existing.priority,
        category: existing.category,
        repeat_rule: existing.repeat_rule,
      });
    }
  }

  return { updated, spawnedNext };
}

export async function snoozeTaskReminder(id: string, minutes: number): Promise<Task> {
  const snoozedAt = new Date(Date.now() + minutes * 60 * 1000).toISOString();
  return updateTask(id, { remind_at: snoozedAt });
}

// --- Jadwal mata kuliah mingguan (terpisah dari tugas) ---

export async function listCourseSchedules(): Promise<CourseSchedule[]> {
  return readAllSchedules().sort(
    (a, b) =>
      a.day - b.day ||
      a.start_time.localeCompare(b.start_time) ||
      a.course_name.localeCompare(b.course_name)
  );
}

export async function createCourseSchedules(
  inputs: CreateCourseScheduleInput[]
): Promise<CourseSchedule[]> {
  const normalized = inputs.map(normalizeCourseScheduleInput);
  if (normalized.length === 0) return [];

  const now = new Date().toISOString();
  const created: CourseSchedule[] = normalized.map((entry) => ({
    ...entry,
    id: Crypto.randomUUID(),
    created_at: now,
    updated_at: now,
  }));

  const all = readAllSchedules();
  all.push(...created);
  writeAllSchedules(all);
  return created;
}

export async function createCourseSchedule(
  input: CreateCourseScheduleInput
): Promise<CourseSchedule> {
  const [created] = await createCourseSchedules([input]);
  return created;
}

export async function deleteCourseSchedule(id: string): Promise<void> {
  writeAllSchedules(readAllSchedules().filter((entry) => entry.id !== id));
}
