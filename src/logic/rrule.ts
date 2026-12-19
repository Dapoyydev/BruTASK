import type { RepeatFrequency } from '../types/task';

export interface ParsedRRule {
  freq: 'DAILY' | 'WEEKLY' | 'MONTHLY';
  interval: number;
}

export function buildRRule(freq: RepeatFrequency, interval = 1): string | null {
  if (freq === 'NONE') return null;
  const safeInterval = Number.isInteger(interval) && interval > 0 ? interval : 1;
  return safeInterval === 1 ? `FREQ=${freq}` : `FREQ=${freq};INTERVAL=${safeInterval}`;
}

export function parseRRule(rule: string | null | undefined): ParsedRRule | null {
  if (!rule) return null;
  const cleaned = rule.replace(/^RRULE:/i, '').trim().toUpperCase();
  if (!cleaned) return null;

  const parts = Object.fromEntries(
    cleaned
      .split(';')
      .map((p) => p.split('='))
      .filter((pair): pair is [string, string] => pair.length === 2)
  );

  const freq = parts.FREQ;
  if (freq !== 'DAILY' && freq !== 'WEEKLY' && freq !== 'MONTHLY') {
    return null;
  }

  const parsedInterval = parts.INTERVAL ? parseInt(parts.INTERVAL, 10) : 1;
  const interval = Number.isFinite(parsedInterval) && parsedInterval > 0 ? parsedInterval : 1;

  return { freq, interval };
}

export function formatRRuleLabel(rule: string | null | undefined): string | null {
  const parsed = parseRRule(rule);
  if (!parsed) return null;

  if (parsed.interval === 1) {
    if (parsed.freq === 'DAILY') return 'HARIAN';
    if (parsed.freq === 'WEEKLY') return 'MINGGUAN';
    return 'BULANAN';
  }

  const unit = parsed.freq === 'DAILY' ? 'HARI' : parsed.freq === 'WEEKLY' ? 'MINGGU' : 'BULAN';
  return `TIAP ${parsed.interval} ${unit}`;
}

/**
 * Computes the next occurrence timestamp (ISO 8601 UTC) from a base date using an RFC 5545 RRULE.
 * Clamps end-of-month dates cleanly (e.g., Jan 31 + 1 month -> Feb 28/29 instead of rolling into March).
 */
export function computeNextOccurrence(baseIso: string, rule: string): string | null {
  const parsed = parseRRule(rule);
  if (!parsed) return null;

  const base = new Date(baseIso);
  if (Number.isNaN(base.getTime())) return null;

  const next = new Date(base.getTime());

  if (parsed.freq === 'DAILY') {
    next.setUTCDate(next.getUTCDate() + parsed.interval);
  } else if (parsed.freq === 'WEEKLY') {
    next.setUTCDate(next.getUTCDate() + parsed.interval * 7);
  } else if (parsed.freq === 'MONTHLY') {
    const originalDay = next.getUTCDate();
    next.setUTCDate(1);
    next.setUTCMonth(next.getUTCMonth() + parsed.interval);
    const daysInTargetMonth = new Date(
      Date.UTC(next.getUTCFullYear(), next.getUTCMonth() + 1, 0)
    ).getUTCDate();
    next.setUTCDate(Math.min(originalDay, daysInTargetMonth));
  }

  return next.toISOString();
}
