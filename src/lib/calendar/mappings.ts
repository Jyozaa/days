import type { ISODate } from "./types";
import {
  addDays,
  compareDates,
  daysBetween,
  isValidISODate,
} from "./arithmetic";

// Map a calendar date to its zero-based circle index within the lifespan range.
// Returns null when the date falls outside [birthDate, horizonDate).
export function dateToIndex(
  date: ISODate,
  birthDate: ISODate,
  horizonDate: ISODate,
): number | null {
  if (
    !isValidISODate(date) ||
    !isValidISODate(birthDate) ||
    !isValidISODate(horizonDate)
  ) {
    return null;
  }
  if (
    compareDates(date, birthDate) < 0 ||
    compareDates(date, horizonDate) >= 0
  ) {
    return null;
  }
  return daysBetween(birthDate, date);
}

// Map a zero-based circle index to its calendar date.
// Returns null when the index falls outside [0, totalDays).
export function indexToDate(
  index: number,
  birthDate: ISODate,
  totalDays: number,
): ISODate | null {
  if (!isValidISODate(birthDate) || index < 0 || index >= totalDays) {
    return null;
  }
  return addDays(birthDate, index);
}

// Round-trip: index -> date -> index must be stable.
export function roundTripIndex(
  index: number,
  birthDate: ISODate,
  horizonDate: ISODate,
): boolean {
  const date = indexToDate(
    index,
    birthDate,
    daysBetween(birthDate, horizonDate),
  );
  if (!date) return false;
  return dateToIndex(date, birthDate, horizonDate) === index;
}

// Round-trip: date -> index -> date must be stable.
export function roundTripDate(
  date: ISODate,
  birthDate: ISODate,
  horizonDate: ISODate,
): boolean {
  const index = dateToIndex(date, birthDate, horizonDate);
  if (index === null) return false;
  return (
    indexToDate(index, birthDate, daysBetween(birthDate, horizonDate)) === date
  );
}

export function validateMappings(
  birthDate: ISODate,
  horizonDate: ISODate,
): { valid: boolean; totalDays: number; failures: number } {
  const totalDays = daysBetween(birthDate, horizonDate);
  let failures = 0;
  for (let i = 0; i < totalDays; i++) {
    if (!roundTripIndex(i, birthDate, horizonDate)) failures++;
  }
  return { valid: failures === 0, totalDays, failures };
}
