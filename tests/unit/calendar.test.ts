import {
  describe,
  expect,
  it,
} from "vitest";
import {
  addDays,
  addYears,
  computeLifespan,
  daysBetween,
  daysSinceAllAlive,
  dateToIndex,
  daysOverlapping,
  indexToDate,
  isValidISODate,
  buildPersonRanges,
  roundTripDate,
  roundTripIndex,
  validateMappings,
  eventToIndices,
  isEventOnDate,
  isLeapYear,
} from "@/lib/calendar";
import type { Person } from "@/lib/calendar/types";

// Fictional deterministic profiles (never real family data).
const ALICE: Person = {
  id: "p1",
  displayName: "Alice",
  relationship: "Self",
  birthDate: "1990-03-15",
  lifespanYears: 30,
  accentColour: "#AF674B",
  sortOrder: 1,
  isVisible: true,
  createdAt: "2024-01-01T00:00:00Z",
  updatedAt: "2024-01-01T00:00:00Z",
};

const BOB: Person = {
  id: "p2",
  displayName: "Bob",
  relationship: "Brother",
  birthDate: "1988-07-04",
  lifespanYears: 30,
  accentColour: "#62645F",
  sortOrder: 2,
  isVisible: true,
  createdAt: "2024-01-01T00:00:00Z",
  updatedAt: "2024-01-01T00:00:00Z",
};

const LEAP_BABY: Person = {
  id: "p3",
  displayName: "Leap",
  relationship: "Sister",
  birthDate: "2000-02-29",
  lifespanYears: 24,
  accentColour: "#777970",
  sortOrder: 3,
  isVisible: true,
  createdAt: "2024-01-01T00:00:00Z",
  updatedAt: "2024-01-01T00:00:00Z",
};

const today = "2025-06-10";

describe("calendar arithmetic", () => {
  it("parses valid ISO dates and rejects invalid ones", () => {
    expect(isValidISODate("2025-06-10")).toBe(true);
    expect(isValidISODate("2025-02-29")).toBe(false); // 2025 not leap
    expect(isValidISODate("2024-02-29")).toBe(true);
    expect(isValidISODate("not-a-date")).toBe(false);
    expect(isValidISODate("2025-13-01")).toBe(false);
    expect(isValidISODate("2025-00-10")).toBe(false);
  });

  it("isLeapYear follows Gregorian rules", () => {
    expect(isLeapYear(2024)).toBe(true);
    expect(isLeapYear(2025)).toBe(false);
    expect(isLeapYear(2000)).toBe(true); // 400-year rule
    expect(isLeapYear(1900)).toBe(false); // 100-year rule
    expect(isLeapYear(2400)).toBe(true);
  });

  it("daysBetween counts ordinary years", () => {
    expect(daysBetween("2025-01-01", "2026-01-01")).toBe(365);
  });

  it("daysBetween counts leap years", () => {
    expect(daysBetween("2024-01-01", "2025-01-01")).toBe(366);
    expect(daysBetween("2024-02-28", "2024-03-01")).toBe(2);
  });

  it("daysBetween handles Gregorian century boundary", () => {
    // 1900 is not leap; 2000 is leap.
    expect(daysBetween("1899-12-31", "1900-12-31")).toBe(365);
    expect(daysBetween("1999-12-31", "2000-12-31")).toBe(366);
  });

  it("addYears moves forward exactly N years", () => {
    expect(addYears("2025-06-10", 1)).toBe("2026-06-10");
    expect(addYears("2025-06-10", 0)).toBe("2025-06-10");
  });

  it("Feb 29 birthday uses Feb 28 in non-leap target years", () => {
    expect(addYears("2000-02-29", 1)).toBe("2001-02-28");
    expect(addYears("2000-02-29", 4)).toBe("2004-02-29");
    expect(addYears("2000-02-29", 100)).toBe("2100-02-28"); // 2100 not leap
  });

  it("addDays advances calendar days", () => {
    expect(addDays("2025-01-01", 1)).toBe("2025-01-02");
    expect(addDays("2025-01-31", 1)).toBe("2025-02-01");
    expect(addDays("2024-12-31", 1)).toBe("2025-01-01");
  });
});

describe("lifespan calculation", () => {
  it("first circle maps to birth date; last maps to day before horizon", () => {
    const calc = computeLifespan("2000-01-01", "2000-01-02", 1);
    expect(calc.totalDays).toBe(366); // 2000 is leap
    expect(indexToDate(0, "2000-01-01", calc.totalDays)).toBe("2000-01-01");
    expect(indexToDate(calc.totalDays - 1, "2000-01-01", calc.totalDays)).toBe(
      "2000-12-31",
    );
  });

  it("daysLived excludes the unfinished current day", () => {
    const calc = computeLifespan("2000-01-01", "2000-01-01", 50);
    expect(calc.daysLived).toBe(0);
    expect(calc.todayIndex).toBe(0); // today is the birth date itself
    expect(calc.daysRemaining).toBe(calc.totalDays);
    expect(calc.elapsedPercentage).toBe(0);
  });

  it("counts completed days correctly", () => {
    const calc = computeLifespan("2000-01-01", "2000-01-03", 50);
    expect(calc.daysLived).toBe(2);
    expect(calc.todayIndex).toBe(2); // Jan 3 = index 2
  });

  it("classifies today within horizon", () => {
    const calc = computeLifespan(ALICE.birthDate, today, 100);
    expect(calc.futureBirth).toBe(false);
    expect(calc.horizonExceeded).toBe(false);
    expect(calc.todayIndex).not.toBeNull();
    expect(calc.todayIndex).toBeGreaterThanOrEqual(0);
    expect(calc.todayIndex).toBeLessThan(calc.totalDays);
  });

  it("future birth date: no days lived, all future", () => {
    const calc = computeLifespan("2030-01-01", today, 50);
    expect(calc.futureBirth).toBe(true);
    expect(calc.daysLived).toBe(0);
    expect(calc.todayIndex).toBeNull();
    expect(calc.daysRemaining).toBe(calc.totalDays);
    expect(calc.elapsedPercentage).toBe(0);
  });

  it("exceeded horizon: no negative remaining, percentage clamped at 1", () => {
    const calc = computeLifespan("1950-01-01", today, 30);
    expect(calc.horizonExceeded).toBe(true);
    expect(calc.daysRemaining).toBe(0);
    expect(calc.elapsedPercentage).toBe(1);
    expect(calc.todayIndex).toBeNull();
    // Actual days lived continue to accumulate beyond the horizon.
    expect(calc.daysLived).toBeGreaterThan(calc.totalDays);
    expect(calc.elapsedHorizonDays).toBe(calc.totalDays);
  });

  it("elapsedHorizonDays clamps at totalDays", () => {
    const calc = computeLifespan("1950-01-01", today, 30);
    expect(calc.elapsedHorizonDays).toBe(calc.totalDays);
  });

  it("changed birth date recalculates", () => {
    const first = computeLifespan("2000-01-01", today, 30);
    const second = computeLifespan("2005-01-01", today, 30);
    expect(second.horizonDate).toBe("2035-01-01");
    expect(second.daysLived).toBeLessThan(first.daysLived);
    // Same lifespan length; day counts differ only by leap-day inclusion.
    expect(Math.abs(second.totalDays - first.totalDays)).toBeLessThanOrEqual(1);
  });

  it("changed lifespan horizon changes circle count", () => {
    const short = computeLifespan("2000-01-01", today, 10);
    const long = computeLifespan("2000-01-01", today, 90);
    expect(long.totalDays).toBeGreaterThan(short.totalDays);
    expect(long.horizonDate).toBe("2090-01-01");
  });
});

describe("date/index mappings", () => {
  const birth = "2000-01-01";
  const horizon = "2001-01-01"; // 366 days (2000 leap)

  it("index 0 is birth date", () => {
    expect(dateToIndex(birth, birth, horizon)).toBe(0);
  });

  it("last index is day before horizon", () => {
    const last = dateToIndex("2000-12-31", birth, horizon);
    expect(last).toBe(365);
    expect(indexToDate(365, birth, 366)).toBe("2000-12-31");
  });

  it("index to date mapping", () => {
    expect(indexToDate(0, birth, 366)).toBe("2000-01-01");
    expect(indexToDate(100, birth, 366)).toBe("2000-04-10");
    expect(indexToDate(366, birth, 366)).toBeNull(); // out of range
    expect(indexToDate(-1, birth, 366)).toBeNull();
  });

  it("date outside range returns null", () => {
    expect(dateToIndex("1999-12-31", birth, horizon)).toBeNull(); // before birth
    expect(dateToIndex("2001-01-01", birth, horizon)).toBeNull(); // horizon excluded
    expect(dateToIndex("2001-06-01", birth, horizon)).toBeNull();
  });

  it("mapping round trips for index and date", () => {
    expect(roundTripIndex(0, birth, horizon)).toBe(true);
    expect(roundTripIndex(100, birth, horizon)).toBe(true);
    expect(roundTripIndex(365, birth, horizon)).toBe(true);
    expect(roundTripDate("2000-01-01", birth, horizon)).toBe(true);
    expect(roundTripDate("2000-06-15", birth, horizon)).toBe(true);
    expect(roundTripDate("2001-01-01", birth, horizon)).toBe(false);
  });

  it("validateMappings covers the whole range", () => {
    const result = validateMappings("2000-01-01", "2001-01-01");
    expect(result.valid).toBe(true);
    expect(result.totalDays).toBe(366);
    expect(result.failures).toBe(0);
  });
});

describe("family overlap calculations", () => {
  const ranges = (people: Person[]) =>
    people.map((p) => ({
      personId: p.id,
      displayName: p.displayName,
      birthDate: p.birthDate,
      horizonDate: addYears(p.birthDate, p.lifespanYears)!,
      daysLived: computeLifespan(p.birthDate, today, p.lifespanYears).daysLived,
    }));

  it("computes overlapping days between two lives", () => {
    const [a, b] = ranges([ALICE, BOB]);
    const overlap = daysOverlapping(a, b);
    expect(overlap).toBeGreaterThan(0);
    const bobHorizon = addYears(BOB.birthDate, BOB.lifespanYears)!;
    expect(overlap).toBe(daysBetween(ALICE.birthDate, bobHorizon));
  });

  it("returns zero overlap when lives never coincide", () => {
    const early = {
      personId: "e1",
      displayName: "Early",
      birthDate: "1900-01-01",
      horizonDate: "1910-01-01",
      daysLived: 0,
    };
    const late = {
      personId: "l1",
      displayName: "Late",
      birthDate: "2000-01-01",
      horizonDate: "2010-01-01",
      daysLived: 0,
    };
    expect(daysOverlapping(early, late)).toBe(0);
  });

  it("daysSinceAllAlive is from latest birth to earliest horizon", () => {
    const all = ranges([ALICE, BOB]);
    const since = daysSinceAllAlive(all);
    const latestBirth = ALICE.birthDate; // 1990-03-15 > 1988-07-04
    const earliestHorizon = addYears(BOB.birthDate, BOB.lifespanYears)!; // 2018-07-04 vs 2020-03-15
    expect(since).toBe(daysBetween(latestBirth, earliestHorizon));
  });

  it("daysSinceAllAlive is zero when no common overlap", () => {
    const all = [
      { personId: "a", displayName: "A", birthDate: "1900-01-01", horizonDate: "1905-01-01", daysLived: 0 },
      { personId: "b", displayName: "B", birthDate: "2000-01-01", horizonDate: "2005-01-01", daysLived: 0 },
    ];
    expect(daysSinceAllAlive(all)).toBe(0);
  });

  it("builds person ranges from people and calcs", () => {
    const calcs = new Map(
      [ALICE, BOB].map((p) => [p.id, { horizonDate: addYears(p.birthDate, p.lifespanYears)!, daysLived: 5 }]),
    );
    const built = buildPersonRanges([ALICE, BOB], calcs);
    expect(built).toHaveLength(2);
    expect(built[0].daysLived).toBe(5);
    expect(built[0].horizonDate).toBe(addYears(ALICE.birthDate, ALICE.lifespanYears)!);
    expect(built.map((b) => b.personId)).toEqual([ALICE.id, BOB.id]);
  });
});

describe("leap day birthday handling", () => {
  const leapHorizon = addYears(LEAP_BABY.birthDate, LEAP_BABY.lifespanYears)!;
  it("leap-day birth date horizon stays Feb 29 in leap target years", () => {
    expect(leapHorizon).toBe("2024-02-29");
  });
  it("leap-day birthday falls back to Feb 28 in non-leap target years", () => {
    expect(addYears("2000-02-29", 25)).toBe("2025-02-28");
    expect(addYears("2000-02-29", 100)).toBe("2100-02-28");
  });
  it("lifespan with leap-day birth is valid", () => {
    const calc = computeLifespan("2000-02-29", today, 24);
    expect(calc.totalDays).toBeGreaterThan(0);
    expect(calc.horizonDate).toBe("2024-02-29");
  });
});

describe("event mapping", () => {
  const birth = "2000-01-01";
  const horizon = "2005-01-01";

  it("single-day event maps to one circle", () => {
    const indices = eventToIndices("2000-06-15", null, birth, horizon);
    expect(indices).toEqual([dateToIndex("2000-06-15", birth, horizon)]);
    expect(indices.length).toBe(1);
  });

  it("inclusive date-range event maps consecutive circles", () => {
    const indices = eventToIndices("2000-06-15", "2000-06-17", birth, horizon);
    expect(indices).toEqual([166, 167, 168]); // Jun 15 is day 166 of leap year 2000
  });

  it("event clamped outside lifespan covers overlapping circles only", () => {
    const indices = eventToIndices("1999-12-01", "2000-01-05", birth, horizon);
    expect(indices[0]).toBe(0);
    expect(indices[indices.length - 1]).toBe(4);
  });

  it("isEventOnDate inclusive of start and end", () => {
    expect(isEventOnDate("2000-06-15", "2000-06-17", "2000-06-15")).toBe(true);
    expect(isEventOnDate("2000-06-15", "2000-06-17", "2000-06-17")).toBe(true);
    expect(isEventOnDate("2000-06-15", "2000-06-17", "2000-06-14")).toBe(false);
    expect(isEventOnDate("2000-06-15", null, "2000-06-15")).toBe(true);
    expect(isEventOnDate("2000-06-15", null, "2000-06-16")).toBe(false);
  });
});

describe("timezone / deterministic today", () => {
  it("computeLifespan uses injected today for determinism", () => {
    const a = computeLifespan("2000-01-01", "2000-06-01", 50);
    const b = computeLifespan("2000-01-01", "2000-06-02", 50);
    expect(b.daysLived).toBe(a.daysLived + 1);
  });
});
