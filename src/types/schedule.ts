// Jadwal mata kuliah mingguan yang berulang tiap minggu.
// Terpisah dari Task: tidak punya status selesai dan tidak dicentang.

export type ScheduleDay = 1 | 2 | 3 | 4 | 5 | 6 | 7; // 1 = Senin ... 7 = Minggu

export type ScheduleKind = 'TEORI' | 'PRAKTIKUM';

export interface CourseSchedule {
  id: string;
  course_name: string;
  day: ScheduleDay;
  start_time: string; // "HH:MM" 24 jam
  end_time: string; // "HH:MM" 24 jam
  room: string | null;
  lecturer: string | null;
  class_name: string | null; // mis. "A"
  semester: number | null; // mis. 5
  kind: ScheduleKind;
  created_at: string; // ISO 8601 UTC
  updated_at: string; // ISO 8601 UTC
}

export interface CreateCourseScheduleInput {
  course_name: string;
  day: ScheduleDay;
  start_time: string;
  end_time: string;
  room?: string | null;
  lecturer?: string | null;
  class_name?: string | null;
  semester?: number | null;
  kind?: ScheduleKind;
}

export const DAY_NAMES_ID: Record<ScheduleDay, string> = {
  1: 'SENIN',
  2: 'SELASA',
  3: 'RABU',
  4: 'KAMIS',
  5: 'JUMAT',
  6: 'SABTU',
  7: 'MINGGU',
};

export const DAY_SHORT_ID: Record<ScheduleDay, string> = {
  1: 'SEN',
  2: 'SEL',
  3: 'RAB',
  4: 'KAM',
  5: 'JUM',
  6: 'SAB',
  7: 'MIN',
};

export const ALL_SCHEDULE_DAYS: ScheduleDay[] = [1, 2, 3, 4, 5, 6, 7];

// Kelas Davi: dipakai untuk menandai kelompok terpilih duluan saat impor.
export const DEFAULT_IMPORT_SEMESTER = 5;
export const DEFAULT_IMPORT_CLASS = 'A';

/** Hari ini dalam format ScheduleDay (Senin = 1 ... Minggu = 7). */
export function scheduleDayOf(date: Date): ScheduleDay {
  const jsDay = date.getDay(); // 0 = Minggu ... 6 = Sabtu
  return (jsDay === 0 ? 7 : jsDay) as ScheduleDay;
}

/**
 * Normalisasi jam ketikan bebas ("8", "8.00", "08:00", "8:5") menjadi
 * "HH:MM". Mengembalikan null bila tidak masuk akal.
 */
export function normalizeTime(value: string): string | null {
  const match = value.trim().match(/^(\d{1,2})(?:[.:](\d{1,2}))?$/);
  if (!match) return null;
  const hour = Number(match[1]);
  const minute = match[2] === undefined ? 0 : Number(match[2]);
  if (hour > 23 || minute > 59) return null;
  return `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`;
}

export type NormalizedScheduleInput = Omit<CourseSchedule, 'id' | 'created_at' | 'updated_at'>;

/**
 * Validasi + normalisasi satu entri jadwal sebelum disimpan.
 * Melempar Error berbahasa Indonesia bila tidak valid.
 */
export function normalizeCourseScheduleInput(
  input: CreateCourseScheduleInput
): NormalizedScheduleInput {
  const courseName = input.course_name.trim().replace(/\s+/g, ' ');
  if (!courseName) {
    throw new Error('Nama mata kuliah tidak boleh kosong.');
  }
  if (!ALL_SCHEDULE_DAYS.includes(input.day)) {
    throw new Error('Hari jadwal tidak valid.');
  }
  const startTime = normalizeTime(input.start_time);
  const endTime = normalizeTime(input.end_time);
  if (!startTime || !endTime) {
    throw new Error('Jam jadwal harus format HH:MM, contoh 08:00.');
  }
  if (endTime <= startTime) {
    throw new Error('Jam selesai harus setelah jam mulai.');
  }
  const semester =
    input.semester === null || input.semester === undefined
      ? null
      : Math.round(input.semester);
  if (semester !== null && (semester < 1 || semester > 14)) {
    throw new Error('Semester harus antara 1 dan 14.');
  }
  const clean = (value: string | null | undefined): string | null => {
    const trimmed = value?.trim().replace(/\s+/g, ' ');
    return trimmed ? trimmed : null;
  };
  const className = clean(input.class_name);
  return {
    course_name: courseName.slice(0, 120),
    day: input.day,
    start_time: startTime,
    end_time: endTime,
    room: clean(input.room),
    lecturer: clean(input.lecturer),
    class_name: className ? className.toUpperCase().slice(0, 16) : null,
    semester,
    kind: input.kind === 'PRAKTIKUM' ? 'PRAKTIKUM' : 'TEORI',
  };
}
