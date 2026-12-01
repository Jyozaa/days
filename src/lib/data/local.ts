import type { DataRepository } from "./repository";
import type { Person, Event, VisualisationSettings } from "@/lib/calendar/types";

const STORAGE_KEY = "days-local-data";

interface LocalStore {
  people: Person[];
  events: Event[];
  settings: VisualisationSettings | null;
}

function emptyStore(): LocalStore {
  return { people: [], events: [], settings: null };
}

function loadStore(): LocalStore {
  if (typeof window === "undefined") return emptyStore();
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return emptyStore();
    const parsed = JSON.parse(raw);
    return {
      people: Array.isArray(parsed.people) ? parsed.people : [],
      events: Array.isArray(parsed.events) ? parsed.events : [],
      settings: parsed.settings || null,
    };
  } catch {
    return emptyStore();
  }
}

function saveStore(store: LocalStore): void {
  if (typeof window === "undefined") return;
  localStorage.setItem(STORAGE_KEY, JSON.stringify(store));
}

function nextId(): string {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

function nowISO(): string {
  return new Date().toISOString();
}

export class LocalRepository implements DataRepository {
  async getPeople(): Promise<Person[]> {
    return loadStore().people;
  }

  async getPerson(id: string): Promise<Person | null> {
    return (loadStore().people.find((p) => p.id === id) || null);
  }

  async createPerson(
    person: Omit<Person, "id" | "createdAt" | "updatedAt">,
  ): Promise<Person> {
    const store = loadStore();
    const created: Person = {
      ...person,
      id: nextId(),
      createdAt: nowISO(),
      updatedAt: nowISO(),
    };
    store.people.push(created);
    saveStore(store);
    return created;
  }

  async updatePerson(id: string, patch: Partial<Person>): Promise<Person | null> {
    const store = loadStore();
    const idx = store.people.findIndex((p) => p.id === id);
    if (idx === -1) return null;
    const updated = { ...store.people[idx], ...patch, updatedAt: nowISO() };
    store.people[idx] = updated;
    saveStore(store);
    return updated;
  }

  async deletePerson(id: string): Promise<boolean> {
    const store = loadStore();
    const before = store.people.length;
    store.people = store.people.filter((p) => p.id !== id);
    store.events = store.events.filter((e) => !e.personIds.includes(id));
    const changed = store.people.length !== before;
    if (changed) saveStore(store);
    return changed;
  }

  async getEvents(personId?: string): Promise<Event[]> {
    const events = loadStore().events;
    if (!personId) return events;
    return events.filter((e) => e.personIds.includes(personId));
  }

  async getEvent(id: string): Promise<Event | null> {
    return (loadStore().events.find((e) => e.id === id) || null);
  }

  async createEvent(
    event: Omit<Event, "id" | "createdAt" | "updatedAt">,
  ): Promise<Event> {
    const store = loadStore();
    const created: Event = {
      ...event,
      id: nextId(),
      createdAt: nowISO(),
      updatedAt: nowISO(),
    };
    store.events.push(created);
    saveStore(store);
    return created;
  }

  async updateEvent(id: string, patch: Partial<Event>): Promise<Event | null> {
    const store = loadStore();
    const idx = store.events.findIndex((e) => e.id === id);
    if (idx === -1) return null;
    const updated = { ...store.events[idx], ...patch, updatedAt: nowISO() };
    store.events[idx] = updated;
    saveStore(store);
    return updated;
  }

  async deleteEvent(id: string): Promise<boolean> {
    const store = loadStore();
    const before = store.events.length;
    store.events = store.events.filter((e) => e.id !== id);
    const changed = store.events.length !== before;
    if (changed) saveStore(store);
    return changed;
  }

  async getSettings(): Promise<VisualisationSettings | null> {
    return loadStore().settings;
  }

  async updateSettings(
    patch: Partial<VisualisationSettings>,
  ): Promise<VisualisationSettings> {
    const store = loadStore();
    const current = store.settings || this.defaultSettings();
    const updated = { ...current, ...patch, updatedAt: nowISO() };
    store.settings = updated;
    saveStore(store);
    return updated;
  }

  async exportData(): Promise<string> {
    return JSON.stringify(loadStore(), null, 2);
  }

  async importData(json: string): Promise<void> {
    const parsed = JSON.parse(json) as Partial<LocalStore>;
    const store: LocalStore = {
      people: Array.isArray(parsed.people) ? parsed.people : [],
      events: Array.isArray(parsed.events) ? parsed.events : [],
      settings: parsed.settings || null,
    };
    saveStore(store);
  }

  private defaultSettings(): VisualisationSettings {
    return {
      ownerId: "local",
      defaultPersonId: null,
      defaultLifespanYears: 90,
      timezone: "Europe/London",
      theme: "light",
      backgroundColour: "#FAF9F6",
      elapsedCircleColour: "#62645F",
      futureCircleColour: "#DADAD5",
      todayAccent: "#AF674B",
      eventAccentColours: ["#8A8C7B", "#AF674B", "#5B6770"],
      circleSize: 4,
      circleSpacing: 2,
      defaultView: "individual",
      publicVisibility: false,
      createdAt: nowISO(),
      updatedAt: nowISO(),
    };
  }
}

export const localRepository = new LocalRepository();
