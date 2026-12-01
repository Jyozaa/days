import { z } from "zod";

export const personSchema = z.object({
  id: z.string().optional(),
  displayName: z.string().min(1).max(100),
  relationship: z.string().max(100),
  birthDate: z.string(),
  lifespanYears: z.number().int().min(1).max(150),
  accentColour: z.string().optional(),
  sortOrder: z.number().int().optional(),
  isVisible: z.boolean().optional(),
});

export const eventSchema = z.object({
  id: z.string().optional(),
  title: z.string().min(1).max(200),
  description: z.string().max(2000).optional().nullable(),
  startDate: z.string(),
  endDate: z.string().optional().nullable(),
  category: z.string().max(100),
  colour: z.string().optional().nullable(),
  visibility: z.enum(["public", "private"]),
  personIds: z.array(z.string()).min(1),
});

export const settingsSchema = z.object({
  defaultLifespanYears: z.number().int().min(1).max(150).optional(),
  timezone: z.string().optional(),
  theme: z.enum(["light", "dark", "system"]).optional(),
  backgroundColour: z.string().optional(),
  elapsedCircleColour: z.string().optional(),
  futureCircleColour: z.string().optional(),
  todayAccent: z.string().optional(),
  eventAccentColours: z.array(z.string()).optional(),
  circleSize: z.number().int().min(1).max(20).optional(),
  circleSpacing: z.number().int().min(0).max(20).optional(),
  defaultView: z.enum(["individual", "family"]).optional(),
  publicVisibility: z.boolean().optional(),
});

export type PersonInput = z.infer<typeof personSchema>;
export type EventInput = z.infer<typeof eventSchema>;
export type SettingsInput = z.infer<typeof settingsSchema>;

export function validatePerson(data: unknown) {
  return personSchema.safeParse(data);
}

export function validateEvent(data: unknown) {
  return eventSchema.safeParse(data);
}

export function validateSettings(data: unknown) {
  return settingsSchema.safeParse(data);
}
