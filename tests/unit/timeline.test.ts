import { describe, it, expect, vi } from "vitest";
import { timelineRange, gridLayout, position, hitDay } from "@/lib/timeline";
import { validateEvent, validateImport, groupEvents } from "@/lib/events";
import {
  computeLifespan,
  daysBetween,
  indexToDate,
  dateToIndex,
  todayInTimezone,
} from "@/lib/calendar";
describe("single timeline", () => {
  it("includes pre-birth events without adding them to lifespan statistics", () => {
    const r = timelineRange("2000-01-01", 85, ["1998-01-01"]);
    expect(r.start).toBe("1998-01-01");
    expect(r.total).toBe(daysBetween(r.start, r.end));
    expect(computeLifespan("2000-01-01", "2001-01-01", 85).daysLived).toBe(366);
    expect(dateToIndex("1998-01-01", r.start, r.end)).toBe(0);
    expect(indexToDate(0, r.start, r.total)).toBe(r.start);
  });
  it.each([280, 330, 759, 1000])(
    "maps resized dots and square corners at %i pixels",
    (width) => {
      const l = gridLayout(width, 31000);
      const i = l.columns + 2,
        p = position(i, l.columns, l.pitch);
      expect(
        hitDay(p.x + 0.1, p.y + 0.1, l.columns, l.pitch, 31000, new Set([i])),
      ).toBe(i);
      expect(
        hitDay(p.x + 0.1, p.y + 0.1, l.columns, l.pitch, 31000, new Set()),
      ).toBeNull();
      expect(p.x + 10).toBeLessThanOrEqual(width);
    },
  );
  it("maps today to its real row", () => {
    const r = timelineRange("2000-01-01", 85, ["1999-01-01"]);
    const i = dateToIndex("2025-01-01", r.start, r.end)!;
    expect(indexToDate(i, r.start, r.total)).toBe("2025-01-01");
    expect(position(i, 18, 18).y).toBe(Math.floor(i / 18) * 18);
  });
  it("uses London day at summer UTC midnight boundary", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-06-01T23:30:00Z"));
    expect(todayInTimezone("Europe/London")).toBe("2026-06-02");
    vi.useRealTimers();
  });
});
describe("published event validation", () => {
  const event = {
    date: "2000-01-01",
    title: "A day",
    description: null,
    url: null,
  };
  it("supports multiple events on a day", () =>
    expect(
      groupEvents([
        { ...event, id: 1 },
        { ...event, id: 2, title: "Another day" },
      ]).get(event.date),
    ).toHaveLength(2));
  it.each([
    { ...event, date: "2001-02-29" },
    { ...event, title: "" },
    { ...event, url: "javascript:alert(1)" },
    { ...event, url: "https://user:pass@example.com" },
    { ...event, description: "a".repeat(5001) },
  ])("rejects invalid input", (v) => expect(() => validateEvent(v)).toThrow());
  it("imports exports while ignoring database ids", () => {
    expect(
      validateImport(JSON.parse(JSON.stringify([{ ...event, id: 1 }]))),
    ).toEqual([{ ...event, media: [] }]);
    expect(() => validateImport({})).toThrow();
  });
});
