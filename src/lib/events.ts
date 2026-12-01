import { validateMedia, type EventMedia } from "./media.ts";
import { isValidISODate } from "./calendar/arithmetic.ts";
export interface TimelineEvent {
  id: number;
  date: string;
  title: string;
  description: string | null;
  url: string | null;
  media?: EventMedia[];
}
export type EventInput = Omit<TimelineEvent, "id">;
export function validateEvent(value: unknown, horizon?: string): EventInput {
  if (!value || typeof value !== "object") throw new Error("Invalid event.");
  const v = value as Record<string, unknown>;
  if (
    typeof v.date !== "string" ||
    !isValidISODate(v.date) ||
    v.date < "1900-01-01" ||
    v.date > "2300-12-31"
  )
    throw new Error("Use a real date between 1900 and 2300.");
  if (horizon && v.date >= horizon)
    throw new Error(
      "Event date must be before the configured lifespan horizon (" +
        horizon +
        ").",
    );
  if (typeof v.title !== "string" || !v.title.trim() || v.title.length > 200)
    throw new Error("Title must contain 1–200 characters.");
  const optional = (key: string, max: number) => {
    const x = v[key];
    if (x == null || x === "") return null;
    if (typeof x !== "string" || x.length > max)
      throw new Error(`Invalid ${key}.`);
    return x.trim() || null;
  };
  const description = optional("description", 5000),
    url = optional("url", 2048);
  if (url) {
    let u;
    try {
      u = new URL(url);
    } catch {
      throw new Error("Invalid URL.");
    }
    if (!["http:", "https:"].includes(u.protocol) || u.username || u.password)
      throw new Error("Use an HTTP or HTTPS URL without credentials.");
  }
  return {
    date: v.date,
    title: v.title.trim(),
    description,
    url,
    media: validateMedia(v.media),
  };
}
export function validateImport(value: unknown, horizon?: string): EventInput[] {
  if (!Array.isArray(value) || value.length > 1000)
    throw new Error("Import an array of up to 1,000 events.");
  return value.map((v) => validateEvent(v, horizon));
}
export function groupEvents(events: TimelineEvent[]) {
  const groups = new Map<string, TimelineEvent[]>();
  for (const e of events)
    groups.set(e.date, [...(groups.get(e.date) || []), e]);
  return groups;
}
