import type { ISODate, Person } from "./types";
import { compareDates, daysBetween } from "./arithmetic";

// Overlapping life = calendar days during which people were alive at the same time.
// Lives are aligned against actual calendar dates, not by age. A person's life
// begins on their birth date (inclusive) and ends at their horizon (exclusive).

export interface PersonRange {
  personId: string;
  displayName: string;
  birthDate: ISODate;
  horizonDate: ISODate;
  daysLived: number;
}

// Intersection of two half-open date ranges [start, end).
function intersectDays(
  aStart: ISODate,
  aEnd: ISODate,
  bStart: ISODate,
  bEnd: ISODate,
): number {
  const latestStart = compareDates(aStart, bStart) >= 0 ? aStart : bStart;
  const earliestEnd = compareDates(aEnd, bEnd) <= 0 ? aEnd : bEnd;
  if (compareDates(latestStart, earliestEnd) >= 0) return 0;
  return daysBetween(latestStart, earliestEnd);
}

export function daysOverlapping(
  personA: PersonRange,
  personB: PersonRange,
): number {
  return intersectDays(
    personA.birthDate,
    personA.horizonDate,
    personB.birthDate,
    personB.horizonDate,
  );
}

// Days since all selected people have been alive simultaneously: from the latest
// birth date among them to the earliest horizon date among them (clamped at 0).
export function daysSinceAllAlive(
  people: PersonRange[],
): number {
  if (people.length === 0) return 0;
  let latestBirth = people[0].birthDate;
  let earliestHorizon = people[0].horizonDate;
  for (const p of people.slice(1)) {
    if (compareDates(p.birthDate, latestBirth) > 0) latestBirth = p.birthDate;
    if (compareDates(p.horizonDate, earliestHorizon) < 0) earliestHorizon = p.horizonDate;
  }
  return intersectDays(latestBirth, earliestHorizon, latestBirth, earliestHorizon);
}

// Build PersonRange entries from people and their lifespan calculations.
export function buildPersonRanges(
  people: Person[],
  calcs: Map<string, { horizonDate: ISODate; daysLived: number }>,
): PersonRange[] {
  return people.map((p) => {
    const calc = calcs.get(p.id);
    return {
      personId: p.id,
      displayName: p.displayName,
      birthDate: p.birthDate,
      horizonDate: calc?.horizonDate || p.birthDate,
      daysLived: calc?.daysLived || 0,
    };
  });
}
