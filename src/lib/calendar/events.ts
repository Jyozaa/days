import type { ISODate } from "./types";
import { dateToIndex } from "./mappings";
import { compareDates, daysBetween, isValidISODate } from "./arithmetic";

// Map an event's date range to the set of circle indices it covers within a
// person's lifespan. Single-day events cover one circle; date-range events cover
// consecutive circles inclusive of start and end (clamped to lifespan range).
export function eventToIndices(
  eventStart: ISODate,
  eventEnd: ISODate | null,
  birthDate: ISODate,
  horizonDate: ISODate,
): number[] {
  if (!isValidISODate(eventStart)) return [];
  const end = eventEnd || eventStart;
  if (!isValidISODate(end)) return [];

  const startIndex = dateToIndex(eventStart, birthDate, horizonDate);
  const endIndex = dateToIndex(end, birthDate, horizonDate);

  // Clamp to the lifespan range. Events partly outside the range still cover
  // the overlapping circles.
  const clampedStart = startIndex === null ? 0 : Math.max(startIndex, 0);
  const clampedEnd =
    endIndex === null
      ? daysBetween(birthDate, horizonDate) - 1
      : Math.min(endIndex, daysBetween(birthDate, horizonDate) - 1);

  if (clampedEnd < clampedStart) return [];

  const indices: number[] = [];
  for (let i = clampedStart; i <= clampedEnd; i++) indices.push(i);
  return indices;
}

export function isEventOnDate(
  eventStart: ISODate,
  eventEnd: ISODate | null,
  date: ISODate,
): boolean {
  if (!isValidISODate(eventStart) || !isValidISODate(date)) return false;
  const end = eventEnd || eventStart;
  return compareDates(date, eventStart) >= 0 && compareDates(date, end) <= 0;
}
