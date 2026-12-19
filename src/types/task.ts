export type Priority = 'LOW' | 'MEDIUM' | 'HIGH';

export type SyncStatus = 'SYNCED' | 'PENDING_PUSH' | 'ERROR';

export type TaskTab = 'HARI_INI' | 'MENDATANG' | 'TERLEWAT' | 'SELESAI';

export type RepeatFrequency = 'NONE' | 'DAILY' | 'WEEKLY' | 'MONTHLY';

export interface Task {
  id: string;
  title: string;
  notes: string | null;
  due_at: string | null; // ISO 8601 UTC
  duration_minutes: number;
  remind_at: string | null; // ISO 8601 UTC
  priority: Priority;
  category: string;
  repeat_rule: string | null; // RFC 5545 RRULE e.g. FREQ=DAILY;INTERVAL=1
  is_completed: boolean;
  completed_at: string | null; // ISO 8601 UTC
  is_deleted: boolean;
  sync_enabled: boolean;
  google_calendar_id: string | null;
  google_event_id: string | null;
  etag: string | null;
  sync_status: SyncStatus;
  updated_at: string; // ISO 8601 UTC
}

export interface CreateTaskInput {
  title: string;
  notes?: string | null;
  due_at?: string | null;
  duration_minutes?: number;
  remind_at?: string | null;
  priority?: Priority;
  category?: string;
  repeat_rule?: string | null;
}

export interface UpdateTaskInput {
  title?: string;
  notes?: string | null;
  due_at?: string | null;
  duration_minutes?: number;
  remind_at?: string | null;
  priority?: Priority;
  category?: string;
  repeat_rule?: string | null;
  is_completed?: boolean;
  completed_at?: string | null;
}

export const MAX_TITLE_LENGTH = 120;
export const DEFAULT_DURATION_MINUTES = 30;
export const DEFAULT_CATEGORY = 'UMUM';
export const DEFAULT_PRIORITY: Priority = 'MEDIUM';
