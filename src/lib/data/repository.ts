import type {
  Event,
  Person,
  VisualisationSettings,
} from "@/lib/calendar/types";

export interface DataRepository {
  // People
  getPeople(): Promise<Person[]>;
  getPerson(id: string): Promise<Person | null>;
  createPerson(person: Omit<Person, "id" | "createdAt" | "updatedAt">): Promise<Person>;
  updatePerson(id: string, patch: Partial<Person>): Promise<Person | null>;
  deletePerson(id: string): Promise<boolean>;

  // Events
  getEvents(personId?: string): Promise<Event[]>;
  getEvent(id: string): Promise<Event | null>;
  createEvent(event: Omit<Event, "id" | "createdAt" | "updatedAt">): Promise<Event>;
  updateEvent(id: string, patch: Partial<Event>): Promise<Event | null>;
  deleteEvent(id: string): Promise<boolean>;

  // Settings
  getSettings(): Promise<VisualisationSettings | null>;
  updateSettings(patch: Partial<VisualisationSettings>): Promise<VisualisationSettings>;

  // Import/export
  exportData(): Promise<string>;
  importData(json: string): Promise<void>;
}

export interface RepositoryError extends Error {
  status?: number;
  code?: string;
}
