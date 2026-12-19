const MONTHS_ID = ['JAN', 'FEB', 'MAR', 'APR', 'MEI', 'JUN', 'JUL', 'AGU', 'SEP', 'OKT', 'NOV', 'DES'];
const DAYS_ID = ['MIN', 'SEN', 'SEL', 'RAB', 'KAM', 'JUM', 'SAB'];

export type DuePreset = 'TODAY' | 'TOMORROW' | 'NEXT_WEEK' | 'NEXT_MONTH' | 'TWO_MONTHS';

export const DUE_PRESETS: { key: DuePreset; label: string }[] = [
  { key: 'TODAY', label: 'HARI INI' },
  { key: 'TOMORROW', label: 'BESOK' },
  { key: 'NEXT_WEEK', label: 'MINGGU DEPAN' },
  { key: 'NEXT_MONTH', label: '+1 BULAN' },
  { key: 'TWO_MONTHS', label: '+2 BULAN' },
];

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

export function formatTimeHHmm(date: Date): string {
  return `${pad2(date.getHours())}:${pad2(date.getMinutes())}`;
}

export function toDateInputValue(date: Date): string {
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
}

export function applyDateInput(base: Date, ymd: string): Date | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(ymd.trim());
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;

  const next = new Date(base.getTime());
  next.setFullYear(year, month - 1, day);
  // Reject overflowed calendar dates such as 2027-02-31
  if (next.getFullYear() !== year || next.getMonth() !== month - 1 || next.getDate() !== day) {
    return null;
  }
  return next;
}

export function applyTimeInput(base: Date, hm: string): Date | null {
  const match = /^(\d{2}):(\d{2})$/.exec(hm.trim());
  if (!match) return null;
  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  if (hours < 0 || hours > 23 || minutes < 0 || minutes > 59) return null;

  const next = new Date(base.getTime());
  next.setHours(hours, minutes, 0, 0);
  return next;
}

export function addMonthsClamped(base: Date, months: number): Date {
  const originalDay = base.getDate();
  const next = new Date(base.getTime());
  next.setDate(1);
  next.setMonth(next.getMonth() + months);
  const daysInTargetMonth = new Date(next.getFullYear(), next.getMonth() + 1, 0).getDate();
  next.setDate(Math.min(originalDay, daysInTargetMonth));
  return next;
}

export function computeDuePreset(preset: DuePreset, now: Date = new Date()): Date {
  if (preset === 'TODAY') {
    const d = new Date(now.getTime());
    d.setHours(20, 0, 0, 0);
    if (d.getTime() <= now.getTime()) {
      d.setHours(23, 59, 0, 0);
    }
    return d;
  }

  let d: Date;
  if (preset === 'TOMORROW') {
    d = new Date(now.getTime());
    d.setDate(d.getDate() + 1);
  } else if (preset === 'NEXT_WEEK') {
    d = new Date(now.getTime());
    d.setDate(d.getDate() + 7);
  } else if (preset === 'NEXT_MONTH') {
    d = addMonthsClamped(now, 1);
  } else {
    d = addMonthsClamped(now, 2);
  }
  d.setHours(9, 0, 0, 0);
  return d;
}

export function formatDueShort(iso: string | null, now: Date = new Date()): string | null {
  if (!iso) return null;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;

  const isSameDay =
    d.getFullYear() === now.getFullYear() &&
    d.getMonth() === now.getMonth() &&
    d.getDate() === now.getDate();

  const tomorrow = new Date(now);
  tomorrow.setDate(tomorrow.getDate() + 1);
  const isTomorrow =
    d.getFullYear() === tomorrow.getFullYear() &&
    d.getMonth() === tomorrow.getMonth() &&
    d.getDate() === tomorrow.getDate();

  const timeStr = formatTimeHHmm(d);
  if (isSameDay) return `HARI INI ${timeStr}`;
  if (isTomorrow) return `BESOK ${timeStr}`;

  const yearPart = d.getFullYear() !== now.getFullYear() ? ` ${d.getFullYear()}` : '';
  return `${d.getDate()} ${MONTHS_ID[d.getMonth()]}${yearPart} ${timeStr}`;
}

export function formatHeaderDate(now: Date = new Date()): string {
  return `${DAYS_ID[now.getDay()]}, ${now.getDate()} ${MONTHS_ID[now.getMonth()]} ${now.getFullYear()}`;
}

export function formatFullDateTime(iso: string | null): string {
  if (!iso) return 'Belum diatur';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return 'Belum diatur';
  return `${DAYS_ID[d.getDay()]}, ${d.getDate()} ${MONTHS_ID[d.getMonth()]} ${d.getFullYear()} · ${formatTimeHHmm(d)}`;
}
