import * as SQLite from 'expo-sqlite';
import * as Crypto from 'expo-crypto';
import {
  CreateTaskInput,
  DEFAULT_CATEGORY,
  DEFAULT_DURATION_MINUTES,
  DEFAULT_PRIORITY,
  Priority,
  SyncStatus,
  Task,
  UpdateTaskInput,
} from '../types/task';
import {
  CourseSchedule,
  CreateCourseScheduleInput,
  normalizeCourseScheduleInput,
  ScheduleDay,
  ScheduleKind,
} from '../types/schedule';
import { computeNextOccurrence } from '../logic/rrule';
import { validateTaskTitle } from '../logic/taskFilters';

interface TaskRow {
  id: string;
  title: string;
  notes: string | null;
  due_at: string | null;
  duration_minutes: number;
  remind_at: string | null;
  priority: Priority;
  category: string;
  repeat_rule: string | null;
  is_completed: number;
  completed_at: string | null;
  is_deleted: number;
  sync_enabled: number;
  google_calendar_id: string | null;
  google_event_id: string | null;
  etag: string | null;
  sync_status: SyncStatus;
  updated_at: string;
}

interface CourseScheduleRow {
  id: string;
  course_name: string;
  day: number;
  start_time: string;
  end_time: string;
  room: string | null;
  lecturer: string | null;
  class_name: string | null;
  semester: number | null;
  kind: ScheduleKind;
  created_at: string;
  updated_at: string;
}

function mapRowToCourseSchedule(row: CourseScheduleRow): CourseSchedule {
  return {
    id: row.id,
    course_name: row.course_name,
    day: row.day as ScheduleDay,
    start_time: row.start_time,
    end_time: row.end_time,
    room: row.room,
    lecturer: row.lecturer,
    class_name: row.class_name,
    semester: row.semester,
    kind: row.kind,
    created_at: row.created_at,
    updated_at: row.updated_at,
  };
}

let dbPromise: Promise<SQLite.SQLiteDatabase> | null = null;

function mapRowToTask(row: TaskRow): Task {
  return {
    id: row.id,
    title: row.title,
    notes: row.notes,
    due_at: row.due_at,
    duration_minutes: row.duration_minutes,
    remind_at: row.remind_at,
    priority: row.priority,
    category: row.category,
    repeat_rule: row.repeat_rule,
    is_completed: row.is_completed === 1,
    completed_at: row.completed_at,
    is_deleted: row.is_deleted === 1,
    sync_enabled: row.sync_enabled === 1,
    google_calendar_id: row.google_calendar_id,
    google_event_id: row.google_event_id,
    etag: row.etag,
    sync_status: row.sync_status,
    updated_at: row.updated_at,
  };
}

export function initDatabase(): Promise<SQLite.SQLiteDatabase> {
  if (!dbPromise) {
    dbPromise = (async () => {
      const db = await SQLite.openDatabaseAsync('brutask.db');
      await db.execAsync(`
        PRAGMA journal_mode = WAL;

        CREATE TABLE IF NOT EXISTS tasks (
          id TEXT PRIMARY KEY NOT NULL,
          title TEXT NOT NULL,
          notes TEXT,
          due_at TEXT,
          duration_minutes INTEGER NOT NULL DEFAULT 30,
          remind_at TEXT,
          priority TEXT NOT NULL DEFAULT 'MEDIUM' CHECK (priority IN ('LOW', 'MEDIUM', 'HIGH')),
          category TEXT NOT NULL DEFAULT 'UMUM',
          repeat_rule TEXT,
          is_completed INTEGER NOT NULL DEFAULT 0,
          completed_at TEXT,
          is_deleted INTEGER NOT NULL DEFAULT 0,
          sync_enabled INTEGER NOT NULL DEFAULT 0,
          google_calendar_id TEXT,
          google_event_id TEXT UNIQUE,
          etag TEXT,
          sync_status TEXT NOT NULL DEFAULT 'PENDING_PUSH' CHECK (sync_status IN ('SYNCED', 'PENDING_PUSH', 'ERROR')),
          updated_at TEXT NOT NULL
        );

        CREATE INDEX IF NOT EXISTS idx_tasks_active_due
          ON tasks (is_deleted, is_completed, due_at);

        CREATE TABLE IF NOT EXISTS calendar_sync_state (
          google_calendar_id TEXT PRIMARY KEY NOT NULL,
          next_sync_token TEXT,
          last_synced_at TEXT
        );

        CREATE TABLE IF NOT EXISTS course_schedule (
          id TEXT PRIMARY KEY NOT NULL,
          course_name TEXT NOT NULL,
          day INTEGER NOT NULL CHECK (day BETWEEN 1 AND 7),
          start_time TEXT NOT NULL,
          end_time TEXT NOT NULL,
          room TEXT,
          lecturer TEXT,
          class_name TEXT,
          semester INTEGER,
          kind TEXT NOT NULL DEFAULT 'TEORI' CHECK (kind IN ('TEORI', 'PRAKTIKUM')),
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL
        );

        CREATE INDEX IF NOT EXISTS idx_course_schedule_day_time
          ON course_schedule (day, start_time);
      `);
      return db;
    })();
  }
  return dbPromise;
}

export async function listTasks(): Promise<Task[]> {
  const db = await initDatabase();
  const rows = await db.getAllAsync<TaskRow>(
    'SELECT * FROM tasks WHERE is_deleted = 0 ORDER BY updated_at DESC'
  );
  return rows.map(mapRowToTask);
}

export async function getTaskById(id: string): Promise<Task | null> {
  const db = await initDatabase();
  const row = await db.getFirstAsync<TaskRow>('SELECT * FROM tasks WHERE id = ?', id);
  return row ? mapRowToTask(row) : null;
}

export async function createTask(input: CreateTaskInput): Promise<Task> {
  const validation = validateTaskTitle(input.title);
  if (!validation.ok) {
    throw new Error(validation.error);
  }

  const db = await initDatabase();
  const now = new Date().toISOString();
  const id = Crypto.randomUUID();
  const category = (input.category?.trim() || DEFAULT_CATEGORY).toUpperCase().slice(0, 24);
  const duration =
    input.duration_minutes && input.duration_minutes > 0
      ? Math.round(input.duration_minutes)
      : DEFAULT_DURATION_MINUTES;
  const priority = input.priority ?? DEFAULT_PRIORITY;
  const notes = input.notes?.trim() ? input.notes.trim() : null;
  const dueAt = input.due_at ?? null;
  const remindAt = input.remind_at ?? null;
  const repeatRule = input.repeat_rule ?? null;

  await db.runAsync(
    `INSERT INTO tasks (
      id, title, notes, due_at, duration_minutes, remind_at, priority, category,
      repeat_rule, is_completed, completed_at, is_deleted, sync_enabled,
      google_calendar_id, google_event_id, etag, sync_status, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 0, NULL, 0, 0, NULL, NULL, NULL, 'PENDING_PUSH', ?)`,
    id,
    validation.title,
    notes,
    dueAt,
    duration,
    remindAt,
    priority,
    category,
    repeatRule,
    now
  );

  const created = await getTaskById(id);
  if (!created) throw new Error('Gagal menyimpan tugas baru.');
  return created;
}

export async function updateTask(id: string, patch: UpdateTaskInput): Promise<Task> {
  const existing = await getTaskById(id);
  if (!existing || existing.is_deleted) {
    throw new Error('Tugas tidak ditemukan.');
  }

  let nextTitle = existing.title;
  if (patch.title !== undefined) {
    const validation = validateTaskTitle(patch.title);
    if (!validation.ok) throw new Error(validation.error);
    nextTitle = validation.title;
  }

  const nextNotes =
    patch.notes !== undefined ? (patch.notes?.trim() ? patch.notes.trim() : null) : existing.notes;
  const nextDueAt = patch.due_at !== undefined ? patch.due_at : existing.due_at;
  const nextDuration =
    patch.duration_minutes !== undefined && patch.duration_minutes > 0
      ? Math.round(patch.duration_minutes)
      : existing.duration_minutes;
  const nextRemindAt = patch.remind_at !== undefined ? patch.remind_at : existing.remind_at;
  const nextPriority = patch.priority ?? existing.priority;
  const nextCategory =
    patch.category !== undefined
      ? (patch.category.trim() || DEFAULT_CATEGORY).toUpperCase().slice(0, 24)
      : existing.category;
  const nextRepeat = patch.repeat_rule !== undefined ? patch.repeat_rule : existing.repeat_rule;
  const nextCompleted = patch.is_completed !== undefined ? patch.is_completed : existing.is_completed;
  const nextCompletedAt =
    patch.completed_at !== undefined
      ? patch.completed_at
      : patch.is_completed !== undefined
        ? patch.is_completed
          ? new Date().toISOString()
          : null
        : existing.completed_at;
  const now = new Date().toISOString();

  const db = await initDatabase();
  await db.runAsync(
    `UPDATE tasks SET
      title = ?, notes = ?, due_at = ?, duration_minutes = ?, remind_at = ?,
      priority = ?, category = ?, repeat_rule = ?, is_completed = ?, completed_at = ?,
      sync_status = 'PENDING_PUSH', updated_at = ?
     WHERE id = ?`,
    nextTitle,
    nextNotes,
    nextDueAt,
    nextDuration,
    nextRemindAt,
    nextPriority,
    nextCategory,
    nextRepeat,
    nextCompleted ? 1 : 0,
    nextCompletedAt,
    now,
    id
  );

  const updated = await getTaskById(id);
  if (!updated) throw new Error('Gagal memperbarui tugas.');
  return updated;
}

export async function softDeleteTask(id: string): Promise<void> {
  const db = await initDatabase();
  const now = new Date().toISOString();
  await db.runAsync(
    `UPDATE tasks SET is_deleted = 1, sync_status = 'PENDING_PUSH', updated_at = ? WHERE id = ?`,
    now,
    id
  );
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
  const db = await initDatabase();
  const rows = await db.getAllAsync<CourseScheduleRow>(
    'SELECT * FROM course_schedule ORDER BY day ASC, start_time ASC, course_name ASC'
  );
  return rows.map(mapRowToCourseSchedule);
}

export async function createCourseSchedules(
  inputs: CreateCourseScheduleInput[]
): Promise<CourseSchedule[]> {
  const normalized = inputs.map(normalizeCourseScheduleInput);
  if (normalized.length === 0) return [];

  const db = await initDatabase();
  const now = new Date().toISOString();
  const created: CourseSchedule[] = normalized.map((entry) => ({
    ...entry,
    id: Crypto.randomUUID(),
    created_at: now,
    updated_at: now,
  }));

  await db.withTransactionAsync(async () => {
    for (const entry of created) {
      await db.runAsync(
        `INSERT INTO course_schedule (
          id, course_name, day, start_time, end_time, room, lecturer,
          class_name, semester, kind, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        entry.id,
        entry.course_name,
        entry.day,
        entry.start_time,
        entry.end_time,
        entry.room,
        entry.lecturer,
        entry.class_name,
        entry.semester,
        entry.kind,
        entry.created_at,
        entry.updated_at
      );
    }
  });

  return created;
}

export async function createCourseSchedule(
  input: CreateCourseScheduleInput
): Promise<CourseSchedule> {
  const [created] = await createCourseSchedules([input]);
  return created;
}

export async function deleteCourseSchedule(id: string): Promise<void> {
  const db = await initDatabase();
  await db.runAsync('DELETE FROM course_schedule WHERE id = ?', id);
}
