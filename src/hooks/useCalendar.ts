import { useMemo, useCallback } from "react";
import type {
  CircleState,
  ISODate,
  Person,
  VisualisationSettings,
} from "@/lib/calendar/types";
import {
  dateToIndex,
  indexToDate,
  isDateWithinRange,
  lifespanForPerson,
} from "@/lib/calendar";

interface UseCalendarOptions {
  person: Person | null;
  settings: VisualisationSettings | null;
  today?: ISODate; // injected for determinism
  eventIndicesByPerson?: Map<string, Set<number>>; // precomputed event circle indices per person
}

export function useCalendar({
  person,
  settings,
  today,
  eventIndicesByPerson,
}: UseCalendarOptions) {
  const calc = useMemo(() => {
    if (!person || !settings) return null;
    return lifespanForPerson(person, settings, today);
  }, [person, settings, today]);

  const circles = useMemo((): CircleState[] => {
    if (!calc || !person) return [];
    const { birthDate, totalDays, daysLived, todayIndex } = calc;
    const circles: CircleState[] = [];
    for (let i = 0; i < totalDays; i++) {
      const date = indexToDate(i, birthDate, totalDays)!;
      let state: CircleState["state"] = "future";
      if (i < daysLived) state = "elapsed";
      else if (todayIndex !== null && i === todayIndex) state = "today";
      const eventIds: string[] = [];
      const ageInDays = i;
      circles.push({ index: i, date, state, eventIds, ageInDays });
    }
    return circles;
  }, [calc, person]);

  const circlesWithEvents = useMemo(() => {
    if (!circles.length || !person) return circles;
    const eventIndices = eventIndicesByPerson?.get(person.id);
    if (!eventIndices) return circles;
    return circles.map((c) => ({
      ...c,
      eventIds: eventIndices.has(c.index) ? ["event"] : [],
    }));
  }, [circles, person, eventIndicesByPerson]);

  const todayDate = useMemo(() => (calc ? calc.today : null), [calc]);
  const daysLived = useMemo(() => (calc ? calc.daysLived : 0), [calc]);
  const daysRemaining = useMemo(() => (calc ? calc.daysRemaining : 0), [calc]);
  const elapsedPercentage = useMemo(() => (calc ? calc.elapsedPercentage : 0), [calc]);
  const totalDays = useMemo(() => (calc ? calc.totalDays : 0), [calc]);
  const horizonDate = useMemo(() => (calc ? calc.horizonDate : null), [calc]);
  const todayIndex = useMemo(() => (calc ? calc.todayIndex : null), [calc]);
  const horizonExceeded = useMemo(() => (calc ? calc.horizonExceeded : false), [calc]);
  const futureBirth = useMemo(() => (calc ? calc.futureBirth : false), [calc]);

  const dateToCircleIndex = useCallback(
    (date: ISODate): number | null => {
      if (!calc) return null;
      return dateToIndex(date, calc.birthDate, calc.horizonDate);
    },
    [calc],
  );

  const circleIndexToDate = useCallback(
    (index: number): ISODate | null => {
      if (!calc) return null;
      return indexToDate(index, calc.birthDate, calc.totalDays);
    },
    [calc],
  );

  const isDateInRange = useCallback(
    (date: ISODate): boolean => {
      if (!calc) return false;
      return isDateWithinRange(date, calc);
    },
    [calc],
  );

  return {
    calc,
    circles: circlesWithEvents,
    todayDate,
    daysLived,
    daysRemaining,
    elapsedPercentage,
    totalDays,
    horizonDate,
    todayIndex,
    horizonExceeded,
    futureBirth,
    dateToCircleIndex,
    circleIndexToDate,
    isDateInRange,
  };
}

export type UseCalendarReturn = ReturnType<typeof useCalendar>;
