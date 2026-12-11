// Trip and expense dates are calendar days stored as 'YYYY-MM-DD' "date keys".
// They carry no time or timezone, so a trip planned for Nov 5 stays Nov 5 wherever
// the device is. Never parse a date key with `new Date(key)`: that reads it as UTC
// midnight, which is the previous day west of UTC. Use `parseDateKey` instead.

const DATE_KEY_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;
const DAY_MS = 24 * 60 * 60 * 1000;

const pad = (value: number) => String(value).padStart(2, '0');

export const formatDateKey = (date: Date) => {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
};

export const isDateKey = (value: unknown): value is string => {
  if (typeof value !== 'string') {
    return false;
  }

  const match = DATE_KEY_PATTERN.exec(value);
  if (!match) {
    return false;
  }

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const date = new Date(year, month - 1, day);

  return date.getFullYear() === year && date.getMonth() === month - 1 && date.getDate() === day;
};

// Accepts a date key, a Date, or any timestamp string. Timestamps (including data
// saved before date keys existed) resolve to the device's local calendar day.
export const toDateKey = (value: unknown): string | null => {
  if (value instanceof Date) {
    return Number.isNaN(value.getTime()) ? null : formatDateKey(value);
  }

  if (typeof value !== 'string') {
    return null;
  }

  const trimmed = value.trim();
  if (DATE_KEY_PATTERN.test(trimmed)) {
    return isDateKey(trimmed) ? trimmed : null;
  }

  const parsed = new Date(trimmed);
  return Number.isNaN(parsed.getTime()) ? null : formatDateKey(parsed);
};

// Local midnight of the given day. Returns an invalid Date for unparseable input.
export const parseDateKey = (value: string) => {
  const key = toDateKey(value);
  if (!key) {
    return new Date(Number.NaN);
  }

  const [year, month, day] = key.split('-').map(Number);
  return new Date(year, month - 1, day);
};

export const todayKey = (now = new Date()) => formatDateKey(now);

const toDayNumber = (key: string) => {
  const [year, month, day] = key.split('-').map(Number);
  return Date.UTC(year, month - 1, day) / DAY_MS;
};

// Whole calendar days from `fromKey` to `toKey`. Unaffected by DST because it
// never looks at the time of day.
export const differenceInDays = (toKey: string, fromKey: string) => {
  return toDayNumber(toKey) - toDayNumber(fromKey);
};

export const addDaysToKey = (key: string, days: number) => {
  const date = parseDateKey(key);
  date.setDate(date.getDate() + days);
  return formatDateKey(date);
};

// Month names read the same everywhere; "12/8/2026" is the 8th of December only in the US.
const DISPLAY_DATE: Intl.DateTimeFormatOptions = { month: 'short', day: 'numeric', year: 'numeric' };

export const formatDisplayDate = (key: string, options: Intl.DateTimeFormatOptions = DISPLAY_DATE, locale?: string) => {
  const date = parseDateKey(key);
  return Number.isNaN(date.getTime()) ? '' : date.toLocaleDateString(locale, options);
};

// "Dec 8 – 15, 2026". Some engines (Hermes) lack formatRange, so fall back to two dates.
export const formatDateRange = (startKey: string, endKey: string, locale?: string) => {
  const start = parseDateKey(startKey);
  const end = parseDateKey(endKey);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) {
    return '';
  }

  try {
    const format = new Intl.DateTimeFormat(locale, DISPLAY_DATE);
    if (typeof format.formatRange === 'function') {
      return format.formatRange(start, end);
    }
  } catch {
    // Fall back below.
  }

  const sameYear = start.getFullYear() === end.getFullYear();
  const startText = start.toLocaleDateString(locale, sameYear ? { month: 'short', day: 'numeric' } : DISPLAY_DATE);
  return `${startText} – ${end.toLocaleDateString(locale, DISPLAY_DATE)}`;
};
