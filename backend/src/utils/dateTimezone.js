const env = require('../config/env');

const formatterCache = new Map();

const getFormatter = (timeZone) => {
  if (!formatterCache.has(timeZone)) {
    formatterCache.set(
      timeZone,
      new Intl.DateTimeFormat('en-CA', {
        timeZone,
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        hourCycle: 'h23',
      })
    );
  }
  return formatterCache.get(timeZone);
};

/**
 * Extract calendar and wall-clock parts for a Date in the given IANA timezone.
 */
const getLocalParts = (date = new Date(), timeZone = env.APP_TIMEZONE) => {
  const parts = getFormatter(timeZone).formatToParts(date);
  const map = {};
  for (const part of parts) {
    if (part.type !== 'literal') {
      map[part.type] = Number.parseInt(part.value, 10);
    }
  }
  const year = map.year;
  const month = map.month;
  const day = map.day;
  const hour = map.hour === 24 ? 0 : map.hour;
  const minute = map.minute;
  const second = map.second;
  const dateStr = `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;

  return { year, month, day, hour, minute, second, dateStr };
};

/**
 * Return a Date at 00:00:00.000Z representing the local calendar date in `timeZone`.
 */
const toLocalDateOnly = (date = new Date(), timeZone = env.APP_TIMEZONE) => {
  const { year, month, day } = getLocalParts(date, timeZone);
  return new Date(Date.UTC(year, month - 1, day));
};

/**
 * Parse a YYYY-MM-DD string into a UTC midnight Date.
 */
const parseDateOnlyString = (dateStr) => {
  if (typeof dateStr !== 'string') return null;
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateStr.trim());
  if (!match) return null;
  const year = Number.parseInt(match[1], 10);
  const month = Number.parseInt(match[2], 10);
  const day = Number.parseInt(match[3], 10);
  const d = new Date(Date.UTC(year, month - 1, day));
  if (
    d.getUTCFullYear() !== year ||
    d.getUTCMonth() !== month - 1 ||
    d.getUTCDate() !== day
  ) {
    return null;
  }
  return d;
};

const formatDateOnly = (date) => {
  if (!date) return null;
  return new Date(date).toISOString().slice(0, 10);
};

const endOfDateOnly = (dateOnly) =>
  new Date(
    Date.UTC(
      dateOnly.getUTCFullYear(),
      dateOnly.getUTCMonth(),
      dateOnly.getUTCDate(),
      23,
      59,
      59,
      999
    )
  );

const isWeekendDateOnly = (dateOnly) => [0, 6].includes(dateOnly.getUTCDay());

/**
 * Check if a Date's wall-clock time in `timeZone` is strictly after cutoff `{ hour, minute }`.
 */
const isAfterLocalTime = (date, cutoff, timeZone = env.APP_TIMEZONE) => {
  const parts = getLocalParts(date, timeZone);
  const actualSeconds = parts.hour * 3600 + parts.minute * 60 + parts.second;
  const cutoffSeconds = cutoff.hour * 3600 + cutoff.minute * 60;
  return actualSeconds > cutoffSeconds;
};

/**
 * Convert a local YYYY-MM-DD + HH:mm in `timeZone` into an exact UTC Date.
 */
const localDateTimeToUtc = (dateStr, timeStr, timeZone = env.APP_TIMEZONE) => {
  const dateOnly = parseDateOnlyString(dateStr);
  if (!dateOnly) return null;
  const timeMatch = /^(\d{1,2}):(\d{2})(?::(\d{2}))?$/.exec(String(timeStr).trim());
  if (!timeMatch) return null;

  const year = dateOnly.getUTCFullYear();
  const month = dateOnly.getUTCMonth() + 1;
  const day = dateOnly.getUTCDate();
  const hour = Number.parseInt(timeMatch[1], 10);
  const minute = Number.parseInt(timeMatch[2], 10);
  const second = timeMatch[3] ? Number.parseInt(timeMatch[3], 10) : 0;

  if (hour > 23 || minute > 59 || second > 59) return null;

  const targetAsUtc = Date.UTC(year, month - 1, day, hour, minute, second, 0);
  let candidate = targetAsUtc;

  for (let i = 0; i < 2; i += 1) {
    const shown = getLocalParts(new Date(candidate), timeZone);
    const shownAsUtc = Date.UTC(
      shown.year,
      shown.month - 1,
      shown.day,
      shown.hour,
      shown.minute,
      shown.second,
      0
    );
    const delta = targetAsUtc - shownAsUtc;
    if (delta === 0) break;
    candidate += delta;
  }

  return new Date(candidate);
};

const getMonthBounds = (monthStr, timeZone = env.APP_TIMEZONE) => {
  let year;
  let month;
  if (monthStr) {
    const match = /^(\d{4})-(\d{2})$/.exec(String(monthStr).trim());
    if (!match) return null;
    year = Number.parseInt(match[1], 10);
    month = Number.parseInt(match[2], 10);
    if (month < 1 || month > 12) return null;
  } else {
    const parts = getLocalParts(new Date(), timeZone);
    year = parts.year;
    month = parts.month;
  }

  const start = new Date(Date.UTC(year, month - 1, 1));
  const end = new Date(Date.UTC(year, month, 0));
  const normalizedMonth = `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}`;
  return { start, end, month: normalizedMonth, year, monthNumber: month };
};

module.exports = {
  getLocalParts,
  toLocalDateOnly,
  parseDateOnlyString,
  formatDateOnly,
  endOfDateOnly,
  isWeekendDateOnly,
  isAfterLocalTime,
  localDateTimeToUtc,
  getMonthBounds,
};
