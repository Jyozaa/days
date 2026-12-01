export type ISODate = string;

export interface Person {
  id: string;
  displayName: string;
  relationship: string;
  birthDate: ISODate;
  lifespanYears: number;
  accentColour: string;
  sortOrder: number;
  isVisible: boolean;
  createdAt: ISODate;
  updatedAt: ISODate;
}

export interface Event {
  id: string;
  title: string;
  description: string | null;
  startDate: ISODate;
  endDate: ISODate | null;
  category: string;
  colour: string | null;
  visibility: "public" | "private";
  personIds: string[];
  createdAt: ISODate;
  updatedAt: ISODate;
}

export interface EventPerson {
  eventId: string;
  personId: string;
}

export interface VisualisationSettings {
  ownerId: string;
  defaultPersonId: string | null;
  defaultLifespanYears: number;
  timezone: string;
  theme: "light" | "dark" | "system";
  backgroundColour: string;
  elapsedCircleColour: string;
  futureCircleColour: string;
  todayAccent: string;
  eventAccentColours: string[];
  circleSize: number;
  circleSpacing: number;
  defaultView: "individual" | "family";
  publicVisibility: boolean;
  createdAt: ISODate;
  updatedAt: ISODate;
}

export interface LifespanCalculation {
  birthDate: ISODate;
  today: ISODate;
  horizonDate: ISODate;
  totalDays: number;
  daysLived: number;
  elapsedHorizonDays: number;
  daysRemaining: number;
  elapsedPercentage: number;
  todayIndex: number | null;
  horizonExceeded: boolean;
  futureBirth: boolean;
}

export interface CircleState {
  index: number;
  date: ISODate;
  state: "elapsed" | "today" | "future" | "before-birth";
  eventIds: string[];
  ageInDays: number;
}

export interface FamilyOverlap {
  personId: string;
  displayName: string;
  birthDate: ISODate;
  daysLived: number;
  daysSinceBorn: number;
  overlappingDaysWithOthers: number;
  daysSinceAllAlive: number | null;
}

export interface CalendarConfig {
  timezone: string;
  lifespanYears: number;
  theme: "light" | "dark" | "system";
}

export type CircleStateName = "elapsed" | "today" | "future" | "before-birth";

export interface HitResult {
  index: number | null;
  date: ISODate | null;
  x: number;
  y: number;
}
