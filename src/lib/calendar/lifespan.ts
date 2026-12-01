import type {
  ISODate,
  LifespanCalculation,
  Person,
  VisualisationSettings,
} from "./types";
import {
  addYears,
  compareDates,
  daysBetween,
  isValidISODate,
  todayInTimezone,
} from "./arithmetic";

// February 29 anniversary convention: when the target year is not a leap year,
// the anniversary falls on February 28. Documented in ARCHITECTURE.md.

export interface LifespanInputs {
  birthDate: ISODate;
  today: ISODate;
  lifespanYears: number;
}

export function computeLifespan(
  birthDate: ISODate,
  today: ISODate,
  lifespanYears: number,
): LifespanCalculation {
  if (!isValidISODate(birthDate) || !isValidISODate(today) || lifespanYears <= 0) {
    return emptyLifespan(birthDate, today);
  }

  const horizonDate = addYears(birthDate, lifespanYears);
  if (!horizonDate) {
    return emptyLifespan(birthDate, today);
  }

  const totalDays = daysBetween(birthDate, horizonDate);
  const rawDaysLived = daysBetween(birthDate, today);

  const futureBirth = compareDates(today, birthDate) < 0;
  const horizonExceeded = compareDates(today, horizonDate) >= 0;

  const daysLived = futureBirth ? 0 : Math.max(rawDaysLived, 0);
  const elapsedHorizonDays = horizonExceeded ? totalDays : Math.min(daysLived, totalDays);
  const daysRemaining = horizonExceeded ? 0 : Math.max(totalDays - daysLived, 0);
  const elapsedPercentage =
    totalDays > 0 ? elapsedHorizonDays / totalDays : 0;

  let todayIndex: number | null = null;
  if (!futureBirth && !horizonExceeded) {
    // Today's circle is the day lived so far (0-based). Birth date = index 0.
    todayIndex = daysLived;
    if (todayIndex >= totalDays) todayIndex = null;
  }

  return {
    birthDate,
    today,
    horizonDate,
    totalDays,
    daysLived,
    elapsedHorizonDays,
    daysRemaining,
    elapsedPercentage,
    todayIndex,
    horizonExceeded,
    futureBirth,
  };
}

function emptyLifespan(
  birthDate: ISODate,
  today: ISODate,
): LifespanCalculation {
  return {
    birthDate,
    today,
    horizonDate: birthDate,
    totalDays: 0,
    daysLived: 0,
    elapsedHorizonDays: 0,
    daysRemaining: 0,
    elapsedPercentage: 0,
    todayIndex: null,
    horizonExceeded: false,
    futureBirth: false,
  };
}

// Build a lifespan calculation for a person using settings and an injected today
// (for deterministic tests).
export function lifespanForPerson(
  person: Person,
  settings: Pick<VisualisationSettings, "timezone" | "defaultLifespanYears">,
  today?: ISODate,
): LifespanCalculation {
  const now = today || todayInTimezone(settings.timezone);
  const lifespanYears =
    person.lifespanYears > 0 ? person.lifespanYears : settings.defaultLifespanYears;
  return computeLifespan(person.birthDate, now, lifespanYears);
}

export function isTodayWithinHorizon(calc: LifespanCalculation): boolean {
  return calc.todayIndex !== null;
}

export function isDateWithinRange(
  date: ISODate,
  calc: LifespanCalculation,
): boolean {
  return (
    compareDates(date, calc.birthDate) >= 0 &&
    compareDates(date, calc.horizonDate) < 0
  );
}
