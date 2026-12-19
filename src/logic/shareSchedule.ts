import type { Task } from '../types/task';

export type ShareScope = 'ACTIVE' | 'TODAY' | 'UPCOMING' | 'KELOMPOK';

export const SHARE_SCOPES: { key: ShareScope; label: string }[] = [
  { key: 'ACTIVE', label: 'SEMUA AKTIF' },
  { key: 'TODAY', label: 'HARI INI' },
  { key: 'UPCOMING', label: 'MENDATANG' },
  { key: 'KELOMPOK', label: '#KELOMPOK' },
];

const MONTHS_ID = ['JAN', 'FEB', 'MAR', 'APR', 'MEI', 'JUN', 'JUL', 'AGU', 'SEP', 'OKT', 'NOV', 'DES'];
const DAYS_ID = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'];
const PRIORITY_WEIGHT = { HIGH: 0, MEDIUM: 1, LOW: 2 } as const;

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

function formatDueForShare(iso: string | null, now: Date): string {
  if (!iso) return 'Tanpa deadline';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return 'Tanpa deadline';
  const time = `${pad2(d.getHours())}:${pad2(d.getMinutes())}`;

  const sameDay =
    d.getFullYear() === now.getFullYear() &&
    d.getMonth() === now.getMonth() &&
    d.getDate() === now.getDate();
  if (sameDay) return `HARI INI ${time}`;

  const tomorrow = new Date(now);
  tomorrow.setDate(tomorrow.getDate() + 1);
  const isTomorrow =
    d.getFullYear() === tomorrow.getFullYear() &&
    d.getMonth() === tomorrow.getMonth() &&
    d.getDate() === tomorrow.getDate();
  if (isTomorrow) return `BESOK ${time}`;

  const yearPart = d.getFullYear() !== now.getFullYear() ? ` ${d.getFullYear()}` : '';
  return `${d.getDate()} ${MONTHS_ID[d.getMonth()]}${yearPart} ${time}`;
}

function bucketOf(task: Task, now: Date): 'OVERDUE' | 'TODAY' | 'UPCOMING' {
  if (!task.due_at) return 'TODAY';
  const due = new Date(task.due_at);
  if (Number.isNaN(due.getTime())) return 'TODAY';
  if (due.getTime() < now.getTime()) return 'OVERDUE';

  const endToday = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999);
  return due.getTime() <= endToday.getTime() ? 'TODAY' : 'UPCOMING';
}

function sortTasks(tasks: Task[]): Task[] {
  return [...tasks].sort((a, b) => {
    const dueA = a.due_at ? new Date(a.due_at).getTime() : Number.MAX_SAFE_INTEGER;
    const dueB = b.due_at ? new Date(b.due_at).getTime() : Number.MAX_SAFE_INTEGER;
    if (dueA !== dueB) return dueA - dueB;
    const prioDiff = PRIORITY_WEIGHT[a.priority] - PRIORITY_WEIGHT[b.priority];
    if (prioDiff !== 0) return prioDiff;
    return a.title.localeCompare(b.title);
  });
}

function formatTaskLine(task: Task, index: number, now: Date): string {
  const dueLabel = formatDueForShare(task.due_at, now);
  const lines = [
    `${index}. *[${task.priority}]* ${task.title}`,
    `   Deadline: ${dueLabel} · #${task.category}`,
  ];
  if (task.notes) {
    lines.push(`   Catatan: ${task.notes}`);
  }
  return lines.join('\n');
}

function headerLabel(scope: ShareScope): string {
  if (scope === 'TODAY') return 'DAFTAR TUGAS HARI INI';
  if (scope === 'UPCOMING') return 'DAFTAR TUGAS MENDATANG';
  if (scope === 'KELOMPOK') return 'DAFTAR TUGAS #KELOMPOK';
  return 'DAFTAR TUGAS BRUTASK';
}

export function formatTasksForWhatsApp(
  tasks: Task[],
  scope: ShareScope = 'ACTIVE',
  now: Date = new Date()
): string {
  const active = tasks.filter((t) => !t.is_deleted && !t.is_completed);
  const filtered = active.filter((task) => {
    if (scope === 'TODAY') return bucketOf(task, now) === 'TODAY';
    if (scope === 'UPCOMING') return bucketOf(task, now) === 'UPCOMING';
    if (scope === 'KELOMPOK') return task.category.toUpperCase() === 'KELOMPOK';
    return true;
  });

  const dateLine = `_${DAYS_ID[now.getDay()]}, ${now.getDate()} ${MONTHS_ID[now.getMonth()]} ${now.getFullYear()}_`;
  const title = `*${headerLabel(scope)}*\n${dateLine}`;

  if (filtered.length === 0) {
    const emptyReason =
      scope === 'KELOMPOK'
        ? 'Tidak ada tugas #KELOMPOK yang aktif saat ini.'
        : scope === 'TODAY'
          ? 'Tidak ada tugas untuk hari ini.'
          : scope === 'UPCOMING'
            ? 'Tidak ada tugas mendatang saat ini.'
            : 'Tidak ada tugas aktif saat ini.';
    return `${title}\n\n${emptyReason}`;
  }

  const sections: { key: 'OVERDUE' | 'TODAY' | 'UPCOMING'; heading: string }[] = [
    { key: 'OVERDUE', heading: '*TERLEWAT*' },
    { key: 'TODAY', heading: '*HARI INI*' },
    { key: 'UPCOMING', heading: '*MENDATANG*' },
  ];

  const blocks: string[] = [];
  let counter = 1;

  for (const section of sections) {
    const items = sortTasks(filtered.filter((t) => bucketOf(t, now) === section.key));
    if (items.length === 0) continue;
    const itemText = items.map((t) => formatTaskLine(t, counter++, now)).join('\n');
    blocks.push(`${section.heading}\n${itemText}`);
  }

  return `${title}\n\n${blocks.join('\n\n')}\n\n_Total: ${filtered.length} tugas aktif_`;
}

export function buildWhatsAppUrl(text: string): string {
  return `https://wa.me/?text=${encodeURIComponent(text)}`;
}
