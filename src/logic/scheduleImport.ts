import type {
  CreateCourseScheduleInput,
  ScheduleDay,
  ScheduleKind,
} from '../types/schedule';

// Catatan: file logika ini hanya mengimpor tipe (dihapus saat runtime)
// supaya test node --experimental-strip-types bisa menjalankannya tanpa
// bundler, sama seperti logic/rrule.ts dan logic/taskFilters.ts.
// Konstanta kecil di bawah mengikuti src/types/schedule.ts.
const DAY_NAMES_ID: Record<ScheduleDay, string> = {
  1: 'SENIN',
  2: 'SELASA',
  3: 'RABU',
  4: 'KAMIS',
  5: 'JUMAT',
  6: 'SABTU',
  7: 'MINGGU',
};
const DEFAULT_IMPORT_SEMESTER = 5;
const DEFAULT_IMPORT_CLASS = 'A';

function normalizeTime(value: string): string | null {
  const match = value.trim().match(/^(\d{1,2})(?:[.:](\d{1,2}))?$/);
  if (!match) return null;
  const hour = Number(match[1]);
  const minute = match[2] === undefined ? 0 : Number(match[2]);
  if (hour > 23 || minute > 59) return null;
  return `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`;
}

// Parser impor jadwal dari teks hasil copy-paste PDF / Excel kampus.
// Tahap ini sengaja hanya menerima teks tempel (tanpa dependency baru);
// parser file PDF/Excel asli menyusul setelah ada contoh file kampus.
//
// Yang dikenali:
// - Pemisah kolom: tab (Excel), titik koma, pipa, koma (CSV), atau
//   spasi berurutan (2+). Tanpa pemisah pun dicoba ditebak dari isinya.
// - Baris header Bahasa Indonesia (Hari, Jam, Mata Kuliah, Kelas,
//   Semester, Ruang, Dosen, Jenis, ...).
// - Nama hari Indonesia + singkatan, rentang jam "08.00-09.40" /
//   "08:00–09:40", pola kelas-semester "5A" / "A5" / "Kelas A
//   Semester 5" / "Sem 5 A", kata teori / praktikum.
// - Baris judul kelompok seperti "SEMESTER 5 KELAS A" atau "SENIN"
//   menjadi konteks untuk baris-baris di bawahnya.

export interface ParsedScheduleRow {
  key: string;
  lineNumber: number;
  raw: string;
  course_name: string;
  day: ScheduleDay;
  start_time: string;
  end_time: string;
  room: string | null;
  lecturer: string | null;
  class_name: string | null;
  semester: number | null;
  kind: ScheduleKind;
}

export interface FailedScheduleRow {
  lineNumber: number;
  raw: string;
  reason: string;
}

export interface ScheduleParseResult {
  rows: ParsedScheduleRow[];
  failed: FailedScheduleRow[];
}

export interface ScheduleGroup {
  key: string;
  semester: number | null;
  class_name: string | null;
  label: string;
  /** Kelompok kelas Davi (semester 5 kelas A) terpilih duluan. */
  defaultSelected: boolean;
  rows: ParsedScheduleRow[];
}

type Field =
  | 'day'
  | 'time'
  | 'start'
  | 'end'
  | 'course'
  | 'class'
  | 'semester'
  | 'classSemester'
  | 'room'
  | 'lecturer'
  | 'kind';

const DAY_ALIASES: Record<string, ScheduleDay> = {
  senin: 1,
  sen: 1,
  monday: 1,
  mon: 1,
  selasa: 2,
  sel: 2,
  tuesday: 2,
  tue: 2,
  rabu: 3,
  rab: 3,
  wednesday: 3,
  wed: 3,
  kamis: 4,
  kam: 4,
  thursday: 4,
  thu: 4,
  jumat: 5,
  jum: 5,
  friday: 5,
  fri: 5,
  sabtu: 6,
  sab: 6,
  saturday: 6,
  sat: 6,
  minggu: 7,
  min: 7,
  sunday: 7,
  sun: 7,
};

const DAY_PATTERN = new RegExp(
  `\\b(${Object.keys(DAY_ALIASES).join('|')})\\b`,
  'i'
);

const TIME_RANGE_PATTERN =
  /(\d{1,2})[.:](\d{2})\s*(?:-|–|—|s\/d|sampai)\s*(\d{1,2})[.:](\d{2})/i;

function cleanCell(value: string | undefined): string {
  return (value ?? '').trim().replace(/\s+/g, ' ');
}

function nullableCell(value: string | undefined): string | null {
  const cleaned = cleanCell(value);
  if (!cleaned || cleaned === '-' || cleaned === '—' || cleaned === '–') return null;
  return cleaned;
}

export function parseDayName(value: string): ScheduleDay | null {
  const match = value.toLowerCase().match(DAY_PATTERN);
  if (!match) return null;
  return DAY_ALIASES[match[1].toLowerCase()] ?? null;
}

export function parseTimeRange(
  value: string
): { start_time: string; end_time: string } | null {
  const match = value.match(TIME_RANGE_PATTERN);
  if (!match) return null;
  const start = normalizeTime(`${match[1]}:${match[2]}`);
  const end = normalizeTime(`${match[3]}:${match[4]}`);
  if (!start || !end || end <= start) return null;
  return { start_time: start, end_time: end };
}

export interface ClassSemester {
  class_name: string | null;
  semester: number | null;
}

/** Kenali "5A", "A5", "Kelas A Semester 5", "Sem 5 A", "Semester 5", "Kelas A". */
export function parseClassSemester(value: string): ClassSemester {
  const text = ` ${cleanCell(value)} `;
  let semester: number | null = null;
  let className: string | null = null;

  const semesterMatch = text.match(/\b(?:semester|sem|smt)\.?\s*(\d{1,2})\b/i);
  if (semesterMatch) semester = Number(semesterMatch[1]);

  const classMatch = text.match(/\bkelas\s*[:\-]?\s*([A-Za-z][A-Za-z0-9]*)\b/i);
  if (classMatch) className = classMatch[1].toUpperCase();

  if (semester === null || className === null) {
    // Pola ringkas "5A" / "5-A" / "5/A"
    const compact = text.match(/\b(\d{1,2})\s*[-/]?\s*([A-Za-z])\b/);
    if (compact) {
      if (semester === null) semester = Number(compact[1]);
      if (className === null) className = compact[2].toUpperCase();
    }
  }
  if (semester === null || className === null) {
    // Pola ringkas terbalik "A5" / "A-5" (huruf tunggal saja agar
    // kode ruang seperti "R2" tidak ikut terbaca sebagai kelas).
    const reversed = text.match(/\b([A-Za-z])\s*[-/]\s*(\d{1,2})\b/);
    if (reversed) {
      if (className === null) className = reversed[1].toUpperCase();
      if (semester === null) semester = Number(reversed[2]);
    }
  }
  if (semester !== null && (semester < 1 || semester > 14)) semester = null;
  return { class_name: className, semester };
}

export function parseScheduleKind(value: string): ScheduleKind | null {
  const text = value.toLowerCase();
  if (/\b(praktikum|praktek|praktik|lab)\b/.test(text)) return 'PRAKTIKUM';
  if (/\bteori\b/.test(text)) return 'TEORI';
  return null;
}

function splitCells(line: string): string[] {
  if (line.includes('\t')) return line.split('\t').map(cleanCell);
  if (line.includes(';')) return line.split(';').map(cleanCell);
  if (line.includes('|')) return line.split('|').map(cleanCell);
  const commas = (line.match(/,/g) ?? []).length;
  if (commas >= 3) return line.split(',').map(cleanCell);
  if (/\s{2,}/.test(line.trim())) return line.trim().split(/\s{2,}/).map(cleanCell);
  return [cleanCell(line)];
}

function headerField(cell: string): Field | null {
  const text = cell
    .toLowerCase()
    .replace(/[^a-z0-9/ ]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!text) return null;
  if (/^(no|nomor|#)$/.test(text)) return null;
  if (/(kelas.*semester|semester.*kelas|smt.*kelas|kelas.*smt)/.test(text)) {
    return 'classSemester';
  }
  if (/\b(hari|day)\b/.test(text)) return 'day';
  if (/\b(mata kuliah|matkul|nama mk|mk|course)\b/.test(text)) return 'course';
  if (/\b(jam mulai|mulai|start)\b/.test(text)) return 'start';
  if (/\b(jam selesai|selesai|berakhir|end)\b/.test(text)) return 'end';
  if (/\b(jam|waktu|pukul|time)\b/.test(text)) return 'time';
  if (/\b(semester|sem|smt)\b/.test(text)) return 'semester';
  if (/\b(kelas|rombel|class)\b/.test(text)) return 'class';
  if (/\b(ruang|ruangan|lokasi|tempat|room)\b/.test(text)) return 'room';
  if (/\b(dosen|pengajar|lecturer)\b/.test(text)) return 'lecturer';
  if (/\b(jenis|tipe|kategori|type)\b/.test(text)) return 'kind';
  return null;
}

/** Peta kolom dari baris header, atau null bila baris ini bukan header. */
function detectHeader(cells: string[]): (Field | null)[] | null {
  const fields = cells.map(headerField);
  const recognized = fields.filter((field) => field !== null);
  const hasCourse = fields.includes('course');
  const hasWhen = fields.includes('day') || fields.includes('time') || fields.includes('start');
  if (hasCourse && hasWhen && recognized.length >= 3) return fields;
  return null;
}

interface ParseContext {
  day: ScheduleDay | null;
  class_name: string | null;
  semester: number | null;
  kind: ScheduleKind | null;
}

/**
 * Baris judul kelompok ("SEMESTER 5 KELAS A", "SENIN", "PRAKTIKUM")
 * memperbarui konteks dan tidak menghasilkan baris jadwal.
 */
function applyContextLine(line: string, context: ParseContext): boolean {
  const text = cleanCell(line);
  if (!text || TIME_RANGE_PATTERN.test(text)) return false;
  const words = text.split(' ');
  if (words.length > 6) return false;

  const day = parseDayName(text);
  const { class_name, semester } = parseClassSemester(text);
  const kind = parseScheduleKind(text);
  const mentionsGroup =
    /\b(semester|sem|smt|kelas)\b/i.test(text) || /^\d{1,2}\s*[-/]?\s*[A-Za-z]$/.test(text);
  const isDayOnly = day !== null && words.length <= 2;
  const isKindOnly = kind !== null && words.length <= 2;

  if (!mentionsGroup && !isDayOnly && !isKindOnly) return false;
  if (day !== null && isDayOnly) context.day = day;
  if (class_name !== null) context.class_name = class_name;
  if (semester !== null) context.semester = semester;
  if (kind !== null && isKindOnly) context.kind = kind;
  return true;
}

function isSkippableLine(line: string): boolean {
  const text = cleanCell(line);
  if (!text) return true;
  if (/^[-=_*.\s]+$/.test(text)) return true; // garis pemisah tabel
  if (/^\d{1,3}$/.test(text)) return true; // nomor halaman
  // Judul dokumen, mis. "JADWAL KULIAH SEMESTER GANJIL 2026/2027"
  if (/\bjadwal\b/i.test(text) && !TIME_RANGE_PATTERN.test(text) && !parseDayName(text)) {
    return true;
  }
  return false;
}

function stripLeadingNumbering(value: string): string {
  return value.replace(/^\d{1,3}\s*[.)]\s*/, '').trim();
}

interface RowDraft {
  course_name: string;
  day: ScheduleDay | null;
  start_time: string | null;
  end_time: string | null;
  room: string | null;
  lecturer: string | null;
  class_name: string | null;
  semester: number | null;
  kind: ScheduleKind | null;
}

function draftFromHeaderCells(
  cells: string[],
  header: (Field | null)[],
  context: ParseContext
): RowDraft {
  const draft: RowDraft = {
    course_name: '',
    day: context.day,
    start_time: null,
    end_time: null,
    room: null,
    lecturer: null,
    class_name: context.class_name,
    semester: context.semester,
    kind: context.kind,
  };
  header.forEach((field, index) => {
    if (!field) return;
    const cell = cells[index] ?? '';
    switch (field) {
      case 'day':
        draft.day = parseDayName(cell) ?? draft.day;
        break;
      case 'time': {
        const range = parseTimeRange(cell);
        if (range) {
          draft.start_time = range.start_time;
          draft.end_time = range.end_time;
        }
        break;
      }
      case 'start':
        draft.start_time = normalizeTime(cell.replace('.', ':')) ?? draft.start_time;
        break;
      case 'end':
        draft.end_time = normalizeTime(cell.replace('.', ':')) ?? draft.end_time;
        break;
      case 'course':
        draft.course_name = stripLeadingNumbering(cell);
        break;
      case 'class': {
        const parsed = parseClassSemester(cell);
        draft.class_name = parsed.class_name ?? (nullableCell(cell)?.toUpperCase() ?? null);
        if (parsed.semester !== null) draft.semester = parsed.semester;
        break;
      }
      case 'semester': {
        const parsed = parseClassSemester(cell);
        const numeric = cell.match(/\d{1,2}/);
        draft.semester = parsed.semester ?? (numeric ? Number(numeric[0]) : draft.semester);
        if (parsed.class_name !== null) draft.class_name = parsed.class_name;
        break;
      }
      case 'classSemester': {
        const parsed = parseClassSemester(cell);
        if (parsed.class_name !== null) draft.class_name = parsed.class_name;
        if (parsed.semester !== null) draft.semester = parsed.semester;
        break;
      }
      case 'room':
        draft.room = nullableCell(cell);
        break;
      case 'lecturer':
        draft.lecturer = nullableCell(cell);
        break;
      case 'kind':
        draft.kind = parseScheduleKind(cell) ?? draft.kind;
        break;
    }
  });
  // Jenis kadang menempel di nama mata kuliah, mis. "Basis Data (Praktikum)".
  if (draft.kind === null) draft.kind = parseScheduleKind(draft.course_name);
  return draft;
}

/** Tebak isi baris tanpa header dari pola hari + jam + kelas-semester. */
function draftFromFreeText(line: string, context: ParseContext): RowDraft {
  let rest = ` ${cleanCell(line)} `;
  const draft: RowDraft = {
    course_name: '',
    day: context.day,
    start_time: null,
    end_time: null,
    room: null,
    lecturer: null,
    class_name: context.class_name,
    semester: context.semester,
    kind: context.kind,
  };

  const range = parseTimeRange(rest);
  if (range) {
    draft.start_time = range.start_time;
    draft.end_time = range.end_time;
    rest = rest.replace(TIME_RANGE_PATTERN, ' ');
  }

  const dayMatch = rest.match(DAY_PATTERN);
  if (dayMatch) {
    draft.day = DAY_ALIASES[dayMatch[1].toLowerCase()] ?? draft.day;
    rest = rest.replace(DAY_PATTERN, ' ');
  }

  const kind = parseScheduleKind(rest);
  if (kind !== null) {
    draft.kind = kind;
    rest = rest.replace(/\b(praktikum|praktek|praktik|teori)\b/gi, ' ');
  }

  const classSemester = parseClassSemester(rest);
  if (classSemester.class_name !== null || classSemester.semester !== null) {
    if (classSemester.class_name !== null) draft.class_name = classSemester.class_name;
    if (classSemester.semester !== null) draft.semester = classSemester.semester;
    rest = rest
      .replace(/\bkelas\s*[:\-]?\s*[A-Za-z][A-Za-z0-9]*\b/gi, ' ')
      .replace(/\b(?:semester|sem|smt)\.?\s*\d{1,2}\b/gi, ' ')
      .replace(/\b\d{1,2}\s*[-/]?\s*[A-Za-z]\b/, ' ');
  }

  // Ruangan: "R. 201", "Ruang 3.2", "Lab Komputer 2", "Gedung B 204".
  const roomMatch = rest.match(
    /\b(?:ruang(?:an)?|r\.|lab(?:oratorium)?|gedung)\s*[A-Za-z0-9.]*(?:\s+\d+[A-Za-z0-9.]*)?/i
  );
  if (roomMatch) {
    draft.room = cleanCell(roomMatch[0]);
    rest = rest.replace(roomMatch[0], ' ');
  }

  draft.course_name = stripLeadingNumbering(
    rest.replace(/[|;,\t]+/g, ' ').replace(/\s+/g, ' ').trim()
  );
  return draft;
}

function finalizeDraft(
  draft: RowDraft,
  lineNumber: number,
  raw: string
): ParsedScheduleRow | FailedScheduleRow {
  if (!draft.course_name) {
    return { lineNumber, raw, reason: 'Nama mata kuliah tidak terbaca.' };
  }
  if (draft.day === null) {
    return { lineNumber, raw, reason: 'Hari tidak terbaca (Senin-Minggu).' };
  }
  if (!draft.start_time || !draft.end_time) {
    return { lineNumber, raw, reason: 'Rentang jam tidak terbaca, contoh 08.00-09.40.' };
  }
  return {
    key: `baris-${lineNumber}`,
    lineNumber,
    raw,
    course_name: draft.course_name,
    day: draft.day,
    start_time: draft.start_time,
    end_time: draft.end_time,
    room: draft.room,
    lecturer: draft.lecturer,
    class_name: draft.class_name,
    semester: draft.semester,
    kind: draft.kind ?? 'TEORI',
  };
}

function isParsedRow(
  value: ParsedScheduleRow | FailedScheduleRow
): value is ParsedScheduleRow {
  return 'course_name' in value;
}

/** Parse teks tempelan jadwal menjadi baris terbaca + baris gagal. */
export function parseScheduleText(text: string): ScheduleParseResult {
  const rows: ParsedScheduleRow[] = [];
  const failed: FailedScheduleRow[] = [];
  const seen = new Set<string>();
  const context: ParseContext = { day: null, class_name: null, semester: null, kind: null };
  let header: (Field | null)[] | null = null;

  const lines = text.replace(/\r\n?/g, '\n').split('\n');
  lines.forEach((line, index) => {
    const lineNumber = index + 1;
    if (isSkippableLine(line)) return;

    const cells = splitCells(line);
    const detected = detectHeader(cells);
    if (detected) {
      header = detected;
      return;
    }
    if (applyContextLine(line, context)) return;

    const draft =
      header !== null && cells.length > 1
        ? draftFromHeaderCells(cells, header, context)
        : draftFromFreeText(line, context);
    const result = finalizeDraft(draft, lineNumber, cleanCell(line));
    if (!isParsedRow(result)) {
      failed.push(result);
      return;
    }
    // Baris yang sama persis (mis. tempelan dobel) cukup diambil sekali.
    const signature = [
      result.course_name.toLowerCase(),
      result.day,
      result.start_time,
      result.end_time,
      result.class_name ?? '',
      result.semester ?? '',
      result.kind,
    ].join('|');
    if (seen.has(signature)) return;
    seen.add(signature);
    rows.push(result);
  });

  return { rows, failed };
}

/** Kelompokkan baris hasil parse per semester, lalu kelas. */
export function groupScheduleRows(rows: ParsedScheduleRow[]): ScheduleGroup[] {
  const groups = new Map<string, ScheduleGroup>();
  for (const row of rows) {
    const key = `${row.semester ?? 'tanpa-semester'}|${row.class_name ?? 'tanpa-kelas'}`;
    let group = groups.get(key);
    if (!group) {
      const labelParts: string[] = [];
      if (row.semester !== null) labelParts.push(`SEMESTER ${row.semester}`);
      if (row.class_name !== null) labelParts.push(`KELAS ${row.class_name}`);
      group = {
        key,
        semester: row.semester,
        class_name: row.class_name,
        label: labelParts.length > 0 ? labelParts.join(' · ') : 'TANPA SEMESTER / KELAS',
        defaultSelected:
          row.semester === DEFAULT_IMPORT_SEMESTER &&
          row.class_name === DEFAULT_IMPORT_CLASS,
        rows: [],
      };
      groups.set(key, group);
    }
    group.rows.push(row);
  }

  const sorted = [...groups.values()].sort((a, b) => {
    const semesterA = a.semester ?? Number.MAX_SAFE_INTEGER;
    const semesterB = b.semester ?? Number.MAX_SAFE_INTEGER;
    if (semesterA !== semesterB) return semesterA - semesterB;
    return (a.class_name ?? '￿').localeCompare(b.class_name ?? '￿');
  });
  for (const group of sorted) {
    group.rows.sort(
      (a, b) =>
        a.day - b.day ||
        a.start_time.localeCompare(b.start_time) ||
        a.course_name.localeCompare(b.course_name)
    );
  }
  return sorted;
}

export function parsedRowToInput(row: ParsedScheduleRow): CreateCourseScheduleInput {
  return {
    course_name: row.course_name,
    day: row.day,
    start_time: row.start_time,
    end_time: row.end_time,
    room: row.room,
    lecturer: row.lecturer,
    class_name: row.class_name,
    semester: row.semester,
    kind: row.kind,
  };
}

export function describeParsedRow(row: ParsedScheduleRow): string {
  const parts = [
    `${DAY_NAMES_ID[row.day]} ${row.start_time}-${row.end_time}`,
    row.kind,
  ];
  if (row.room) parts.push(row.room);
  if (row.lecturer) parts.push(row.lecturer);
  return parts.join(' · ');
}
