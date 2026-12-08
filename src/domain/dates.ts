const JAKARTA_TZ = 'Asia/Jakarta';

/**
 * Format a Date object into local Asia/Jakarta parts.
 */
export function getJakartaParts(date: Date = new Date()): {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  weekday: number; // 0 = Sun, 1 = Mon, ..., 6 = Sat
} {
  const formatter = new Intl.DateTimeFormat('en-GB', {
    timeZone: JAKARTA_TZ,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    weekday: 'short',
    hour12: false,
  });
  const parts = formatter.formatToParts(date);
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? '0';
  const weekdayMap: Record<string, number> = {
    Sun: 0,
    Mon: 1,
    Tue: 2,
    Wed: 3,
    Thu: 4,
    Fri: 5,
    Sat: 6,
  };
  const hourRaw = Number(get('hour'));
  return {
    year: Number(get('year')),
    month: Number(get('month')),
    day: Number(get('day')),
    hour: hourRaw === 24 ? 0 : hourRaw,
    minute: Number(get('minute')),
    weekday: weekdayMap[get('weekday')] ?? 1,
  };
}

export function pad2(n: number): string {
  return String(Math.floor(n)).padStart(2, '0');
}

export function formatYMD(year: number, month: number, day: number): string {
  return `${year}-${pad2(month)}-${pad2(day)}`;
}

export function parseYMD(ymd: string): Date {
  const [y, m, d] = ymd.split('-').map(Number);
  return new Date(Date.UTC(y, (m || 1) - 1, d || 1, 12, 0, 0));
}

export function addDaysYMD(ymd: string, deltaDays: number): string {
  const d = parseYMD(ymd);
  d.setUTCDate(d.getUTCDate() + deltaDays);
  return formatYMD(d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate());
}

export function diffDaysYMD(fromYmd: string, toYmd: string): number {
  const a = parseYMD(fromYmd).getTime();
  const b = parseYMD(toYmd).getTime();
  return Math.round((b - a) / (24 * 60 * 60 * 1000));
}

/**
 * Logical day boundary: defaults to 04:00 Asia/Jakarta.
 * Eating at 01:00 or sleeping at 03:00 still counts toward the previous logical day.
 */
export function getLogicalDate(date: Date = new Date(), dayBoundaryHour = 4): string {
  const p = getJakartaParts(date);
  const calendarYmd = formatYMD(p.year, p.month, p.day);
  if (p.hour < dayBoundaryHour) {
    return addDaysYMD(calendarYmd, -1);
  }
  return calendarYmd;
}

export function getJakartaTimeHHMM(date: Date = new Date()): string {
  const p = getJakartaParts(date);
  return `${pad2(p.hour)}:${pad2(p.minute)}`;
}

/**
 * Returns Monday (YYYY-MM-DD) of the ISO week containing `ymd`.
 */
export function getWeekStartMonday(ymd: string): string {
  const d = parseYMD(ymd);
  const dow = d.getUTCDay(); // 0=Sun, 1=Mon...6=Sat
  const offset = dow === 0 ? -6 : 1 - dow;
  return addDaysYMD(ymd, offset);
}

export function getWeekDates(weekStartMonday: string): string[] {
  return Array.from({ length: 7 }, (_, i) => addDaysYMD(weekStartMonday, i));
}

export const DAY_LABELS_ID = ['Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab', 'Min'];

export function formatShortDateId(ymd: string): string {
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
  const [, m, d] = ymd.split('-').map(Number);
  return `${d} ${months[(m || 1) - 1]}`;
}

/**
 * Parse "HH:mm" to minutes since midnight (0..1439).
 */
export function timeToMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(':').map(Number);
  return ((h || 0) % 24) * 60 + (m || 0);
}

export function minutesToHHMM(totalMin: number): string {
  const wrapped = ((Math.round(totalMin) % 1440) + 1440) % 1440;
  return `${pad2(Math.floor(wrapped / 60))}:${pad2(wrapped % 60)}`;
}

/**
 * Calculate sleep duration in minutes from bedTime to wakeTime (crossing midnight supported).
 */
export function calculateSleepDurationMin(bedTime: string, wakeTime: string): number {
  const bed = timeToMinutes(bedTime);
  const wake = timeToMinutes(wakeTime);
  let diff = wake - bed;
  if (diff <= 0) diff += 1440;
  return diff;
}

/**
 * Convert bedtime into "evening offset" minutes relative to 18:00 (0 = 18:00, 360 = 00:00, 540 = 03:00).
 * Makes comparing late bedtimes (e.g. 23:30 vs 00:30 vs 02:30) clean and unambiguous.
 */
export function bedtimeToEveningOffset(hhmm: string): number {
  const mins = timeToMinutes(hhmm);
  return mins >= 18 * 60 ? mins - 18 * 60 : mins + 6 * 60;
}
