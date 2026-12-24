import test from 'node:test';
import assert from 'node:assert/strict';
import { buildRRule, computeNextOccurrence, formatRRuleLabel, parseRRule } from '../logic/rrule.ts';
import {
  classifyTaskTab,
  computeDailyProgress,
  countTasksByTab,
  filterTasksByTab,
  isTaskOverdue,
  validateTaskTitle,
} from '../logic/taskFilters.ts';
import {
  applyDateInput,
  applyTimeInput,
  computeDuePreset,
  formatDueShort,
} from '../utils/dateFormat.ts';
import { buildWhatsAppUrl, formatTasksForWhatsApp } from '../logic/shareSchedule.ts';
import {
  groupScheduleRows,
  parseClassSemester,
  parseScheduleText,
  parseTimeRange,
} from '../logic/scheduleImport.ts';

function makeTask(overrides = {}) {
  return {
    id: 'task-1',
    title: 'Tugas Contoh',
    notes: null,
    due_at: null,
    duration_minutes: 30,
    remind_at: null,
    priority: 'MEDIUM',
    category: 'UMUM',
    repeat_rule: null,
    is_completed: false,
    completed_at: null,
    is_deleted: false,
    sync_enabled: false,
    google_calendar_id: null,
    google_event_id: null,
    etag: null,
    sync_status: 'PENDING_PUSH',
    updated_at: '2026-12-15T04:00:00.000Z',
    ...overrides,
  };
}

test('RRULE build, parse, and label', () => {
  assert.equal(buildRRule('NONE'), null);
  assert.equal(buildRRule('DAILY'), 'FREQ=DAILY');
  assert.equal(buildRRule('WEEKLY', 2), 'FREQ=WEEKLY;INTERVAL=2');

  assert.deepEqual(parseRRule('RRULE:FREQ=MONTHLY;INTERVAL=1'), { freq: 'MONTHLY', interval: 1 });
  assert.equal(parseRRule('INVALID'), null);

  assert.equal(formatRRuleLabel('FREQ=DAILY'), 'HARIAN');
  assert.equal(formatRRuleLabel('FREQ=WEEKLY;INTERVAL=2'), 'TIAP 2 MINGGU');
});

test('RRULE next occurrence handles daily, weekly, and month-end clamping', () => {
  assert.equal(
    computeNextOccurrence('2026-01-10T09:00:00.000Z', 'FREQ=DAILY'),
    '2026-01-11T09:00:00.000Z'
  );
  assert.equal(
    computeNextOccurrence('2026-01-10T09:00:00.000Z', 'FREQ=WEEKLY;INTERVAL=2'),
    '2026-01-24T09:00:00.000Z'
  );
  assert.equal(
    computeNextOccurrence('2026-01-31T09:00:00.000Z', 'FREQ=MONTHLY'),
    '2026-02-28T09:00:00.000Z'
  );
});

test('Task tab classification and overdue detection', () => {
  const now = new Date(2026, 11, 15, 12, 0, 0);

  const overdueTask = makeTask({
    id: '1',
    due_at: new Date(2026, 11, 15, 11, 0, 0).toISOString(),
  });
  const todayTask = makeTask({
    id: '2',
    due_at: new Date(2026, 11, 15, 18, 0, 0).toISOString(),
  });
  const upcomingTask = makeTask({
    id: '3',
    due_at: new Date(2026, 11, 16, 9, 0, 0).toISOString(),
  });
  const doneTask = makeTask({
    id: '4',
    due_at: new Date(2026, 11, 15, 9, 0, 0).toISOString(),
    is_completed: true,
    completed_at: new Date(2026, 11, 15, 10, 0, 0).toISOString(),
  });
  const undatedTask = makeTask({ id: '5', due_at: null });
  const deletedTask = makeTask({ id: '6', is_deleted: true });

  assert.equal(isTaskOverdue(overdueTask, now), true);
  assert.equal(isTaskOverdue(doneTask, now), false);

  assert.equal(classifyTaskTab(overdueTask, now), 'TERLEWAT');
  assert.equal(classifyTaskTab(todayTask, now), 'HARI_INI');
  assert.equal(classifyTaskTab(undatedTask, now), 'HARI_INI');
  assert.equal(classifyTaskTab(upcomingTask, now), 'MENDATANG');
  assert.equal(classifyTaskTab(doneTask, now), 'SELESAI');

  const all = [overdueTask, todayTask, upcomingTask, doneTask, undatedTask, deletedTask];
  assert.deepEqual(countTasksByTab(all, now), {
    HARI_INI: 2,
    MENDATANG: 1,
    TERLEWAT: 1,
    SELESAI: 1,
  });

  const todayList = filterTasksByTab(all, 'HARI_INI', now);
  assert.deepEqual(
    todayList.map((t) => t.id),
    ['2', '5']
  );
});

test('Daily progress and consecutive-day streak calculation', () => {
  const now = new Date(2026, 11, 15, 15, 0, 0);

  const tasks = [
    makeTask({
      id: 'today-done',
      due_at: new Date(2026, 11, 15, 10, 0, 0).toISOString(),
      is_completed: true,
      completed_at: new Date(2026, 11, 15, 10, 30, 0).toISOString(),
    }),
    makeTask({
      id: 'today-open',
      due_at: new Date(2026, 11, 15, 19, 0, 0).toISOString(),
    }),
    makeTask({
      id: 'yest-done',
      is_completed: true,
      completed_at: new Date(2026, 11, 14, 18, 0, 0).toISOString(),
    }),
    makeTask({
      id: 'two-days-ago',
      is_completed: true,
      completed_at: new Date(2026, 11, 13, 9, 0, 0).toISOString(),
    }),
    makeTask({
      id: 'before-gap',
      is_completed: true,
      completed_at: new Date(2026, 11, 11, 9, 0, 0).toISOString(),
    }),
  ];

  const progress = computeDailyProgress(tasks, now);
  assert.equal(progress.completedToday, 1);
  assert.equal(progress.totalToday, 2);
  assert.equal(progress.percent, 50);
  assert.equal(progress.streakDays, 3);
});

test('Title validation enforces non-empty and 120-char max', () => {
  assert.equal(validateTaskTitle('   ').ok, false);
  assert.equal(validateTaskTitle('a'.repeat(121)).ok, false);
  const valid = validateTaskTitle('  Beli kopi  ');
  assert.equal(valid.ok, true);
  if (valid.ok) assert.equal(valid.title, 'Beli kopi');
});

test('Due presets support next week, +1/+2 months with clamping, and cross-year formatting', () => {
  const dec31 = new Date(2026, 11, 31, 10, 0, 0);

  const nextWeek = computeDuePreset('NEXT_WEEK', dec31);
  assert.equal(nextWeek.getFullYear(), 2027);
  assert.equal(nextWeek.getMonth(), 0);
  assert.equal(nextWeek.getDate(), 7);
  assert.equal(nextWeek.getHours(), 9);

  // Dec 31 + 2 months clamps to Feb 28 in non-leap year 2027
  const twoMonths = computeDuePreset('TWO_MONTHS', dec31);
  assert.equal(twoMonths.getFullYear(), 2027);
  assert.equal(twoMonths.getMonth(), 1);
  assert.equal(twoMonths.getDate(), 28);
  assert.equal(formatDueShort(twoMonths.toISOString(), dec31), '28 FEB 2027 09:00');
});

test('Custom date/time input parsers handle valid values and reject invalid calendar dates', () => {
  const base = new Date(2026, 11, 19, 9, 0, 0);
  const updatedDate = applyDateInput(base, '2027-03-15');
  assert.ok(updatedDate);
  assert.equal(updatedDate.getFullYear(), 2027);
  assert.equal(updatedDate.getMonth(), 2);
  assert.equal(updatedDate.getDate(), 15);
  assert.equal(updatedDate.getHours(), 9);

  // Reject impossible Feb 31
  assert.equal(applyDateInput(base, '2027-02-31'), null);

  const updatedTime = applyTimeInput(updatedDate, '17:45');
  assert.ok(updatedTime);
  assert.equal(updatedTime.getHours(), 17);
  assert.equal(updatedTime.getMinutes(), 45);
  assert.equal(applyTimeInput(updatedDate, '25:00'), null);
});

test('WhatsApp text export groups active tasks, filters #KELOMPOK, and encodes URL', () => {
  const now = new Date(2026, 11, 19, 12, 0, 0);
  const sample = [
    makeTask({
      id: 'overdue',
      title: 'Kirim revisi',
      priority: 'HIGH',
      category: 'KELOMPOK',
      due_at: new Date(2026, 11, 19, 10, 0, 0).toISOString(),
    }),
    makeTask({
      id: 'today',
      title: 'Cari dataset',
      priority: 'MEDIUM',
      category: 'PRIBADI',
      notes: '40 gambar',
      due_at: new Date(2026, 11, 19, 20, 0, 0).toISOString(),
    }),
    makeTask({
      id: 'future',
      title: 'Presentasi akhir',
      priority: 'LOW',
      category: 'KELOMPOK',
      due_at: new Date(2027, 1, 19, 9, 0, 0).toISOString(),
    }),
    makeTask({
      id: 'done',
      title: 'Sudah beres',
      is_completed: true,
    }),
    makeTask({
      id: 'deleted',
      title: 'Terhapus',
      is_deleted: true,
    }),
  ];

  const allText = formatTasksForWhatsApp(sample, 'ACTIVE', now);
  assert.match(allText, /\*TERLEWAT\*/);
  assert.match(allText, /\*HARI INI\*/);
  assert.match(allText, /\*MENDATANG\*/);
  assert.match(allText, /19 FEB 2027 09:00/);
  assert.match(allText, /Catatan: 40 gambar/);
  assert.doesNotMatch(allText, /Sudah beres/);
  assert.doesNotMatch(allText, /Terhapus/);
  assert.match(allText, /Total: 3 tugas aktif/);

  const kelompokText = formatTasksForWhatsApp(sample, 'KELOMPOK', now);
  assert.match(kelompokText, /DAFTAR TUGAS #KELOMPOK/);
  assert.match(kelompokText, /Kirim revisi/);
  assert.match(kelompokText, /Presentasi akhir/);
  assert.doesNotMatch(kelompokText, /Cari dataset/);
  assert.match(kelompokText, /Total: 2 tugas aktif/);

  const emptyText = formatTasksForWhatsApp([], 'KELOMPOK', now);
  assert.match(emptyText, /Tidak ada tugas #KELOMPOK yang aktif/);

  const waUrl = buildWhatsAppUrl(kelompokText);
  assert.ok(waUrl.startsWith('https://wa.me/?text='));
  assert.ok(waUrl.includes('%23KELOMPOK'));
});

test('Schedule import parses TSV with Indonesian header, 5A pattern, and dotted time range', () => {
  const text = [
    'Hari\tJam\tMata Kuliah\tKelas\tSemester\tRuang\tDosen\tJenis',
    'Senin\t08.00-09.40\tPemrograman Web\tA\t5\tR. 201\tDr. Sari\tTeori',
    'Selasa\t10:00–11:40\tBasis Data\t5A\t\tLab Komputer 2\tPak Budi\tPraktikum',
    'Rabu\t13.00-14.40\tJaringan Komputer\tB\t5\tR. 305\tBu Ani\tTeori',
  ].join('\n');

  const { rows, failed } = parseScheduleText(text);
  assert.equal(failed.length, 0);
  assert.equal(rows.length, 3);

  assert.equal(rows[0].course_name, 'Pemrograman Web');
  assert.equal(rows[0].day, 1);
  assert.equal(rows[0].start_time, '08:00');
  assert.equal(rows[0].end_time, '09:40');
  assert.equal(rows[0].class_name, 'A');
  assert.equal(rows[0].semester, 5);
  assert.equal(rows[0].kind, 'TEORI');

  // Pola ringkas 5A di kolom kelas mengisi kelas + semester sekaligus.
  assert.equal(rows[1].class_name, 'A');
  assert.equal(rows[1].semester, 5);
  assert.equal(rows[1].kind, 'PRAKTIKUM');
  assert.equal(rows[1].start_time, '10:00');
  assert.equal(rows[1].end_time, '11:40');
});

test('Schedule import reports broken rows with a reason instead of dropping them', () => {
  const text = [
    'Hari\tJam\tMata Kuliah\tKelas\tSemester',
    'Kamis\tbukan jam\tBaris Rusak\tA\t5',
    'baris ngawur tanpa hari dan jam',
  ].join('\n');

  const { rows, failed } = parseScheduleText(text);
  assert.equal(rows.length, 0);
  assert.equal(failed.length, 2);
  assert.match(failed[0].reason, /jam/i);
  assert.equal(failed[0].lineNumber, 2);
});

test('Schedule import groups by semester then class, preselecting semester 5 class A', () => {
  const text = [
    'Hari\tJam\tMata Kuliah\tKelas\tSemester\tJenis',
    'Senin\t08.00-09.40\tPemrograman Web\tA\t5\tTeori',
    'Selasa\t10.00-11.40\tBasis Data\tA\t5\tPraktikum',
    'Rabu\t13.00-14.40\tJaringan Komputer\tB\t5\tTeori',
    'Kamis\t08.00-09.40\tAlgoritma\tA\t3\tTeori',
  ].join('\n');

  const groups = groupScheduleRows(parseScheduleText(text).rows);
  assert.deepEqual(
    groups.map((group) => group.label),
    ['SEMESTER 3 · KELAS A', 'SEMESTER 5 · KELAS A', 'SEMESTER 5 · KELAS B']
  );

  const mine = groups.find((group) => group.label === 'SEMESTER 5 · KELAS A');
  assert.ok(mine);
  assert.equal(mine.defaultSelected, true);
  assert.equal(mine.rows.length, 2);
  assert.equal(groups[0].defaultSelected, false);
  assert.equal(groups[2].defaultSelected, false);
});

test('Schedule import understands class-semester spellings and section headings', () => {
  assert.deepEqual(parseClassSemester('5A'), { class_name: 'A', semester: 5 });
  assert.deepEqual(parseClassSemester('A-5'), { class_name: 'A', semester: 5 });
  assert.deepEqual(parseClassSemester('Kelas A Semester 5'), {
    class_name: 'A',
    semester: 5,
  });
  assert.deepEqual(parseClassSemester('Sem 5 A'), { class_name: 'A', semester: 5 });
  assert.deepEqual(parseTimeRange('08.00-09.40'), {
    start_time: '08:00',
    end_time: '09:40',
  });

  const text = [
    'JADWAL KULIAH SEMESTER GANJIL',
    'SEMESTER 5 KELAS A',
    'Senin 08.00-09.40 Pemrograman Web R. 201 Teori',
    'Rabu 10.00-11.40 Basis Data Praktikum Lab Komputer 2',
  ].join('\n');
  const { rows, failed } = parseScheduleText(text);
  assert.equal(failed.length, 0);
  assert.equal(rows.length, 2);
  assert.equal(rows[0].semester, 5);
  assert.equal(rows[0].class_name, 'A');
  assert.equal(rows[1].kind, 'PRAKTIKUM');
});
