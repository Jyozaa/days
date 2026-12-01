/* eslint-disable @typescript-eslint/no-explicit-any */
// This layer bridges Supabase's untyped client responses; `any` is intentional here.
import { createClient } from "@supabase/supabase-js";
import type { DataRepository, RepositoryError } from "./repository";
import type {
  Event,
  Person,
  VisualisationSettings,
} from "@/lib/calendar/types";

function missingEnv(): never {
  throw new Error(
    "Supabase credentials are not configured. Set NEXT_PUBLIC_SUPABASE_URL, " +
      "NEXT_PUBLIC_SUPABASE_ANON_KEY and SUPABASE_SERVICE_ROLE_KEY. " +
      "Production persistence is unavailable without them.",
  );
}

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

const configured = Boolean(supabaseUrl && supabaseAnonKey && serviceRoleKey);

let adminClient: ReturnType<typeof createClient> | null = null;
function getAdminClient() {
  if (!configured) missingEnv();
  if (!adminClient) {
    adminClient = createClient(supabaseUrl as string, serviceRoleKey as string, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
  }
  return adminClient;
}

function mapPersonRow(row: any): Person {
  return {
    id: row.id,
    displayName: row.display_name,
    relationship: row.relationship,
    birthDate: row.birth_date,
    lifespanYears: row.lifespan_years,
    accentColour: row.accent_colour,
    sortOrder: row.sort_order,
    isVisible: row.is_visible,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function mapEventRow(row: any): Event {
  return {
    id: row.id,
    title: row.title,
    description: row.description,
    startDate: row.start_date,
    endDate: row.end_date,
    category: row.category,
    colour: row.colour,
    visibility: row.visibility,
    personIds: Array.isArray(row.person_ids) ? row.person_ids : [],
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function mapSettingsRow(row: any): VisualisationSettings {
  return {
    ownerId: row.owner_id,
    defaultPersonId: row.default_person_id,
    defaultLifespanYears: row.default_lifespan_years,
    timezone: row.timezone,
    theme: row.theme,
    backgroundColour: row.background_colour,
    elapsedCircleColour: row.elapsed_circle_colour,
    futureCircleColour: row.future_circle_colour,
    todayAccent: row.today_accent,
    eventAccentColours: Array.isArray(row.event_accent_colours)
      ? row.event_accent_colours
      : [],
    circleSize: row.circle_size,
    circleSpacing: row.circle_spacing,
    defaultView: row.default_view,
    publicVisibility: row.public_visibility,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export class SupabaseRepository implements DataRepository {
  private ownerId: string;

  constructor(ownerId: string) {
    if (!configured) missingEnv();
    this.ownerId = ownerId;
  }

  async getPeople(): Promise<Person[]> {
    const sb = getAdminClient() as any;
    const { data, error } = await sb
      .from("people")
      .select("*")
      .eq("owner_id", this.ownerId)
      .order("sort_order", { ascending: true });
    if (error) throw new SupabaseError(error);
    return (Array.isArray(data) ? data : []).map(mapPersonRow);
  }

  async getPerson(id: string): Promise<Person | null> {
    const sb = getAdminClient() as any;
    const { data, error } = await sb
      .from("people")
      .select("*")
      .eq("id", id)
      .eq("owner_id", this.ownerId)
      .maybeSingle();
    if (error || !data) return null;
    return mapPersonRow(data);
  }

  async createPerson(
    person: Omit<Person, "id" | "createdAt" | "updatedAt">,
  ): Promise<Person> {
    const sb = getAdminClient() as any;
    const { data, error } = await sb
      .from("people")
      .insert([
        {
          ...person,
          owner_id: this.ownerId,
          display_name: person.displayName,
          relationship: person.relationship,
          birth_date: person.birthDate,
          lifespan_years: person.lifespanYears,
          accent_colour: person.accentColour,
          sort_order: person.sortOrder,
          is_visible: person.isVisible,
        },
      ])
      .select()
      .single();
    if (error || !data) throw new SupabaseError(error);
    return mapPersonRow(data);
  }

  async updatePerson(id: string, patch: Partial<Person>): Promise<Person | null> {
    const sb = getAdminClient() as any;
    const updates: Record<string, unknown> = { updated_at: new Date().toISOString() };
    if (patch.displayName !== undefined) updates.display_name = patch.displayName;
    if (patch.relationship !== undefined) updates.relationship = patch.relationship;
    if (patch.birthDate !== undefined) updates.birth_date = patch.birthDate;
    if (patch.lifespanYears !== undefined) updates.lifespan_years = patch.lifespanYears;
    if (patch.accentColour !== undefined) updates.accent_colour = patch.accentColour;
    if (patch.sortOrder !== undefined) updates.sort_order = patch.sortOrder;
    if (patch.isVisible !== undefined) updates.is_visible = patch.isVisible;
    const { data, error } = await sb
      .from("people")
      .update(updates)
      .eq("id", id)
      .eq("owner_id", this.ownerId)
      .select()
      .single();
    if (error || !data) return null;
    return mapPersonRow(data);
  }

  async deletePerson(id: string): Promise<boolean> {
    const sb = getAdminClient() as any;
    await sb.from("event_people").delete().eq("person_id", id);
    const { error } = await sb
      .from("people")
      .delete()
      .eq("id", id)
      .eq("owner_id", this.ownerId);
    return !error;
  }

  async getEvents(personId?: string): Promise<Event[]> {
    const sb = getAdminClient() as any;
    const q = sb.from("events").select("*").eq("owner_id", this.ownerId);
    const { data, error } = await q.order("created_at", { ascending: false });
    if (error) throw new SupabaseError(error);
    let events = (Array.isArray(data) ? data : []).map(mapEventRow);
    if (personId) {
      const { data: links, error: lerr } = await sb
        .from("event_people")
        .select("event_id")
        .eq("person_id", personId);
      if (lerr) throw new SupabaseError(lerr);
      const linked = new Set((Array.isArray(links) ? links : []).map((l: any) => l.event_id));
      events = events.filter((e) => linked.has(e.id));
    }
    return events;
  }

  async getEvent(id: string): Promise<Event | null> {
    const sb = getAdminClient() as any;
    const { data, error } = await sb
      .from("events")
      .select("*")
      .eq("id", id)
      .eq("owner_id", this.ownerId)
      .maybeSingle();
    if (error || !data) return null;
    const { data: links } = await sb
      .from("event_people")
      .select("person_id")
      .eq("event_id", id);
    return {
      ...mapEventRow(data),
      personIds: Array.isArray(links) ? links.map((l: any) => l.person_id) : [],
    };
  }

  async createEvent(
    event: Omit<Event, "id" | "createdAt" | "updatedAt">,
  ): Promise<Event> {
    const sb = getAdminClient() as any;
    const { data, error } = await sb
      .from("events")
      .insert([
        {
          ...event,
          owner_id: this.ownerId,
          start_date: event.startDate,
          end_date: event.endDate,
        },
      ])
      .select()
      .single();
    if (error || !data) throw new SupabaseError(error);
    await this.linkEventPeople(data.id, event.personIds);
    return { ...mapEventRow(data), personIds: event.personIds };
  }

  async updateEvent(id: string, patch: Partial<Event>): Promise<Event | null> {
    const sb = getAdminClient() as any;
    const updates: Record<string, unknown> = { updated_at: new Date().toISOString() };
    if (patch.title !== undefined) updates.title = patch.title;
    if (patch.description !== undefined) updates.description = patch.description;
    if (patch.startDate !== undefined) updates.start_date = patch.startDate;
    if (patch.endDate !== undefined) updates.end_date = patch.endDate;
    if (patch.category !== undefined) updates.category = patch.category;
    if (patch.colour !== undefined) updates.colour = patch.colour;
    if (patch.visibility !== undefined) updates.visibility = patch.visibility;
    const { data, error } = await sb
      .from("events")
      .update(updates)
      .eq("id", id)
      .eq("owner_id", this.ownerId)
      .select()
      .single();
    if (error || !data) return null;
    if (patch.personIds !== undefined) await this.linkEventPeople(id, patch.personIds);
    return { ...mapEventRow(data), personIds: patch.personIds || [] };
  }

  async deleteEvent(id: string): Promise<boolean> {
    const sb = getAdminClient() as any;
    const { error } = await sb
      .from("events")
      .delete()
      .eq("id", id)
      .eq("owner_id", this.ownerId);
    return !error;
  }

  async getSettings(): Promise<VisualisationSettings | null> {
    const sb = getAdminClient() as any;
    const { data, error } = await sb
      .from("settings")
      .select("*")
      .eq("owner_id", this.ownerId)
      .maybeSingle();
    if (error || !data) return null;
    return mapSettingsRow(data);
  }

  async updateSettings(
    patch: Partial<VisualisationSettings>,
  ): Promise<VisualisationSettings> {
    const sb = getAdminClient() as any;
    const mapped: Record<string, unknown> = {};
    const keyMap: Record<string, string> = {
      defaultPersonId: "default_person_id",
      defaultLifespanYears: "default_lifespan_years",
      backgroundColour: "background_colour",
      elapsedCircleColour: "elapsed_circle_colour",
      futureCircleColour: "future_circle_colour",
      todayAccent: "today_accent",
      eventAccentColours: "event_accent_colours",
      circleSize: "circle_size",
      circleSpacing: "circle_spacing",
      defaultView: "default_view",
      publicVisibility: "public_visibility",
    };
    for (const [k, v] of Object.entries(patch)) {
      if (k === "ownerId" || k === "createdAt" || k === "updatedAt" || k === "id") continue;
      mapped[keyMap[k] || k] = v;
    }
    mapped.updated_at = new Date().toISOString();
    const { data, error } = await sb
      .from("settings")
      .upsert({ owner_id: this.ownerId, ...mapped })
      .select()
      .single();
    if (error || !data) throw new SupabaseError(error);
    return mapSettingsRow(data);
  }

  async exportData(): Promise<string> {
    const [people, events, settings] = await Promise.all([
      this.getPeople(),
      this.getEvents(),
      this.getSettings(),
    ]);
    return JSON.stringify({ version: 1, people, events, settings }, null, 2);
  }

  async importData(json: string): Promise<void> {
    const parsed = JSON.parse(json);
    if (!parsed || parsed.version !== 1) throw new Error("Invalid import schema version");
    const sb = getAdminClient() as any;
    const people = Array.isArray(parsed.people) ? parsed.people : [];
    const events = Array.isArray(parsed.events) ? parsed.events : [];
    for (const p of people) {
      await sb.from("people").upsert({ ...p, owner_id: this.ownerId });
    }
    for (const e of events) {
      await sb.from("events").upsert({ ...e, owner_id: this.ownerId });
    }
  }

  private async linkEventPeople(eventId: string, personIds: string[]) {
    const sb = getAdminClient() as any;
    await sb.from("event_people").delete().eq("event_id", eventId);
    if (personIds.length) {
      await sb.from("event_people").insert(
        personIds.map((pid) => ({ event_id: eventId, person_id: pid })),
      );
    }
  }

  private defaultSettings(): VisualisationSettings {
    return {
      ownerId: this.ownerId,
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
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
  }
}

class SupabaseError extends Error implements RepositoryError {
  status?: number;
  code?: string;
  constructor(err: any) {
    super(err.message || "Supabase error");
    this.code = err.code;
    this.status = err.status;
  }
}

export { SupabaseError };
export { configured as supabaseConfigured };
