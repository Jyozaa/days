import type { ISODate } from "./types";

// Civil calendar algorithms (Howard Hinnant). Exact, dependency-free,
// timestamp-free date arithmetic. Handles leap years, leap days and the
// Gregorian century rules. All dates are ISO date-only strings (YYYY-MM-DD).

const EPOCH_OFFSET = 719468; // days from 0000-03-01 to 1970-01-01

function truncDiv(a: number, b: number): number {
  return Math.trunc(a / b);
}

// Days since 1970-01-01 for a civil date (Gregorian, proleptic).
export function daysFromCivil(y: number, m: number, d: number): number {
  const yy = m <= 2 ? y - 1 : y;
  const era = truncDiv(yy >= 0 ? yy : yy - 399, 400);
  const yoe = yy - era * 400; // [0, 399]
  const mp = m > 2 ? m - 3 : m + 9;
  const doy = Math.trunc((153 * mp + 2) / 5) + d - 1; // [0, 365]
  const doe = yoe * 365 + truncDiv(yoe, 4) - truncDiv(yoe, 100) + doy; // [0, 146096]
  return era * 146097 + doe - EPOCH_OFFSET;
}

// Civil date (year, month, day) for a day count since 1970-01-01.
export function civilFromDays(z: number): { y: number; m: number; d: number } {
  const z2 = z + EPOCH_OFFSET;
  const era = truncDiv(z2 >= 0 ? z2 : z2 - 146096, 146097); // [0, 100000]
  const doe = z2 - era * 146097; // [0, 146096]
  const yoe = truncDiv(
    doe - truncDiv(doe, 1460) + truncDiv(doe, 36524) - truncDiv(doe, 146096),
    365,
  ); // [0, 399]
  const y = yoe + era * 400;
  const doy = doe - (365 * yoe + truncDiv(yoe, 4) - truncDiv(yoe, 100)); // [0, 365]
  const mp = Math.trunc((5 * doy + 2) / 153); // [0, 11]
  const d = doy - Math.trunc((153 * mp + 2) / 5) + 1; // [1, 31]
  const m = mp < 10 ? mp + 3 : mp - 9; // [1, 12]
  return { y: m <= 2 ? y + 1 : y, m, d };
}

export function parseISODate(value: string): { y: number; m: number; d: number } | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!m) return null;
  const y = Number(m[1]);
  const mo = Number(m[2]);
  const d = Number(m[3]);
  if (mo < 1 || mo > 12 || d < 1 || d > 31) return null;
  // Validate the date is real by round-tripping.
  const back = civilFromDays(daysFromCivil(y, mo, d));
  if (back.y !== y || back.m !== mo || back.d !== d) return null;
  return { y, m: mo, d };
}

export function formatISODate(y: number, m: number, d: number): ISODate {
  return `${String(y).padStart(4, "0")}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
}

export function isValidISODate(value: string): boolean {
  return parseISODate(value) !== null;
}

export function isLeapYear(y: number): boolean {
  return (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;
}

// Number of calendar days from `start` (exclusive) to `end` (inclusive of end day boundary).
// Equivalent to day-number difference. start < end yields a positive count.
export function daysBetween(start: ISODate, end: ISODate): number {
  const s = parseISODate(start);
  const e = parseISODate(end);
  if (!s || !e) return 0;
  return daysFromCivil(e.y, e.m, e.d) - daysFromCivil(s.y, s.m, s.d);
}

// Add `years` calendar years to a date. February 29 anniversaries fall back to
// February 28 in non-leap target years (documented convention).
export function addYears(date: ISODate, years: number): ISODate | null {
  const p = parseISODate(date);
  if (!p) return null;
  const y = p.y + years;
  const m = p.m;
  let d = p.d;
  if (m === 2 && d === 29 && !isLeapYear(y)) {
    d = 28; // Feb 29 anniversary convention: use Feb 28 in non-leap years.
  }
  return formatISODate(y, m, d);
}

// Days in a month.
export function daysInMonth(y: number, m: number): number {
  if (m === 2) return isLeapYear(y) ? 29 : 28;
  if (m === 4 || m === 6 || m === 9 || m === 11) return 30;
  return 31;
}

// Advance a date by `days` calendar days.
export function addDays(date: ISODate, days: number): ISODate | null {
  const p = parseISODate(date);
  if (!p) return null;
  const z = daysFromCivil(p.y, p.m, p.d) + days;
  const c = civilFromDays(z);
  return formatISODate(c.y, c.m, c.d);
}

// Compare two ISO dates: -1 if a < b, 0 if equal, 1 if a > b.
export function compareDates(a: ISODate, b: ISODate): number {
  if (a < b) return -1;
  if (a > b) return 1;
  return 0;
}

// Current calendar date in the configured IANA timezone, as an ISO date string.
// Resolves wall-clock date components in that timezone so DST transitions do not
// shift the date by a day.
export function todayInTimezone(timezone: string): ISODate {
  const now = new Date();
  const formatter = new Intl.DateTimeFormat("en-CA", {
    timeZone: timezone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  });
  const parts = formatter.formatToParts(now);
  const get = (type: string) => Number(parts.find((p) => p.type === type)?.value || 0);
  const y = get("year");
  const m = get("month");
  const d = get("day");
  return formatISODate(y, m, d);
}

// Milliseconds until the next midnight in the configured timezone, used to
// schedule automatic daily progression.
export function msUntilMidnight(timezone: string): number {
  const now = new Date();
  const formatter = new Intl.DateTimeFormat("en-CA", {
    timeZone: timezone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  });
  const parts = formatter.formatToParts(now);
  const get = (type: string) => Number(parts.find((p) => p.type === type)?.value || 0);
  const y = get("year");
  const m = get("month");
  const d = get("day");
  // Build next midnight in the target timezone, then convert to local ms.
  const nextDay = addDays(formatISODate(y, m, d), 1);
  if (!nextDay) return 86400000;
  const [ny, nm, nd] = nextDay.split("-").map(Number);
  // Construct midnight in the target timezone by formatting a local candidate and
  // adjusting; simpler: compute ms to next local day boundary then correct via TZ.
  const target = new Date(
    Date.UTC(ny, nm - 1, nd, 0, 0, 0, 0),
  );
  // Offset correction: find the UTC instant whose wall-clock in `timezone` is next midnight.
  // Iterate a small correction window.
  let candidate = target.getTime();
  for (let i = 0; i < 3; i++) {
    const check = todayInTimezoneOffset(candidate, timezone);
    if (check === nextDay) break;
    candidate += 3600000; // step an hour
  }
  return Math.max(candidate - now.getTime(), 0);
}

function todayInTimezoneOffset(ms: number, timezone: string): ISODate {
  const formatter = new Intl.DateTimeFormat("en-CA", {
    timeZone: timezone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  });
  const parts = formatter.formatToParts(new Date(ms));
  const get = (type: string) => Number(parts.find((p) => p.type === type)?.value || 0);
  return formatISODate(get("year"), get("month"), get("day"));
}
