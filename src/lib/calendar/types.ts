export type ISODate = string;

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
