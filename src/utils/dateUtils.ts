export function toDateKey(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function parseDateKey(dateKey: string): Date {
  const [y, m, d] = dateKey.split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1, 12, 0, 0, 0);
}

export function addDays(dateKey: string, deltaDays: number): string {
  const dt = parseDateKey(dateKey);
  dt.setDate(dt.getDate() + deltaDays);
  return toDateKey(dt);
}

export function daysBetweenDates(fromKey: string, toKey: string): number {
  const from = parseDateKey(fromKey);
  const to = parseDateKey(toKey);
  const msPerDay = 24 * 60 * 60 * 1000;
  return Math.round((to.getTime() - from.getTime()) / msPerDay);
}

export function getSurroundingDateKeys(centerDateKey: string, daysBefore = 4, daysAfter = 2): string[] {
  const keys: string[] = [];
  for (let offset = -daysBefore; offset <= daysAfter; offset++) {
    keys.push(addDays(centerDateKey, offset));
  }
  return keys;
}

export function timeToMinutes(hhmm: string): number {
  const [hStr, mStr] = hhmm.split(':');
  const h = Number(hStr);
  const m = Number(mStr);
  if (Number.isNaN(h) || Number.isNaN(m)) return 0;
  return h * 60 + m;
}

export function nowMinutesOfDay(date: Date = new Date()): number {
  return date.getHours() * 60 + date.getMinutes();
}

export function formatTime12h(hhmm: string): string {
  const [hStr, mStr] = hhmm.split(':');
  const h = Number(hStr);
  const m = Number(mStr);
  if (Number.isNaN(h) || Number.isNaN(m)) return hhmm;
  const period = h >= 12 ? 'PM' : 'AM';
  const hour12 = h % 12 === 0 ? 12 : h % 12;
  return `${hour12}:${String(m).padStart(2, '0')} ${period}`;
}

export function getTimeOfDayBucket(hhmm: string): 'morning' | 'afternoon' | 'evening' | 'bedtime' {
  const mins = timeToMinutes(hhmm);
  if (mins < 12 * 60) return 'morning';
  if (mins < 17 * 60) return 'afternoon';
  if (mins < 21 * 60) return 'evening';
  return 'bedtime';
}

const WEEKDAYS_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTHS_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export function getWeekdayShort(dateKey: string): string {
  return WEEKDAYS_SHORT[parseDateKey(dateKey).getDay()];
}

export function getDayOfMonth(dateKey: string): number {
  return parseDateKey(dateKey).getDate();
}

export function formatShortDate(dateKey: string): string {
  const dt = parseDateKey(dateKey);
  return `${MONTHS_SHORT[dt.getMonth()]} ${dt.getDate()}`;
}

export function formatFullDate(dateKey: string, todayKey?: string): string {
  if (todayKey) {
    if (dateKey === todayKey) return `Today, ${formatShortDate(dateKey)}`;
    if (dateKey === addDays(todayKey, -1)) return `Yesterday, ${formatShortDate(dateKey)}`;
    if (dateKey === addDays(todayKey, 1)) return `Tomorrow, ${formatShortDate(dateKey)}`;
  }
  const dt = parseDateKey(dateKey);
  return `${WEEKDAYS_SHORT[dt.getDay()]}, ${MONTHS_SHORT[dt.getMonth()]} ${dt.getDate()}`;
}

export function formatTimeFromIso(iso: string): string {
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return '';
  const hh = String(dt.getHours()).padStart(2, '0');
  const mm = String(dt.getMinutes()).padStart(2, '0');
  return formatTime12h(`${hh}:${mm}`);
}
