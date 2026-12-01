import type { ISODate } from "@/lib/calendar/types";
import { addDays, dateToIndex, daysBetween, indexToDate } from "@/lib/calendar";

// Row-major dot layout. Circles are arranged left-to-right, top-to-bottom,
// filling the available width. The mapping between a circle index and its date
// is stable and independent of the layout.

export interface LayoutParams {
  width: number;
  height: number;
  circleSize: number; // diameter in CSS pixels
  circleSpacing: number; // gap between circles
  padding: number;
  totalDays: number;
}

export interface LayoutResult {
  columns: number;
  rows: number;
  circleSize: number;
  circleSpacing: number;
  padding: number;
  fieldWidth: number;
  fieldHeight: number;
  positions: { x: number; y: number }[]; // index -> center position
}

export function computeLayout(params: LayoutParams): LayoutResult {
  const { width, circleSize, circleSpacing, padding, totalDays } = params;
  const size = Math.max(1, Math.floor(circleSize));
  const spacing = Math.max(0, Math.floor(circleSpacing));
  const pad = Math.max(0, Math.floor(padding));
  const pitch = size + spacing;

  // Max columns that fit within the width.
  let columns = Math.max(1, Math.floor((width - pad * 2 + spacing) / pitch));
  if (columns * pitch - spacing > width - pad * 2) columns -= 1;
  columns = Math.max(1, columns);

  const rows = totalDays > 0 ? Math.ceil(totalDays / columns) : 0;

  const positions: { x: number; y: number }[] = [];
  for (let i = 0; i < totalDays; i++) {
    const col = i % columns;
    const row = Math.floor(i / columns);
    positions.push({
      x: pad + col * pitch + size / 2,
      y: pad + row * pitch + size / 2,
    });
  }

  const fieldWidth = pad * 2 + columns * pitch - spacing;
  const fieldHeight = pad * 2 + rows * pitch - spacing;

  return {
    columns,
    rows,
    circleSize: size,
    circleSpacing: spacing,
    padding: pad,
    fieldWidth,
    fieldHeight,
    positions,
  };
}

// Hit test: map pointer coordinates (relative to canvas origin, in CSS pixels)
// to the nearest circle index. Returns null when outside any circle.
export function hitTest(
  x: number,
  y: number,
  layout: LayoutResult,
  totalDays: number,
): number | null {
  const { columns, circleSize, circleSpacing, padding, positions } = layout;
  if (columns <= 0 || totalDays <= 0) return null;
  const pitch = circleSize + circleSpacing;
  const pad = padding;
  const col = Math.floor((x - pad + circleSpacing / 2) / pitch);
  const row = Math.floor((y - pad + circleSpacing / 2) / pitch);
  if (col < 0 || col >= columns || row < 0) return null;
  const index = row * columns + col;
  if (index < 0 || index >= totalDays) return null;
  const pos = positions[index];
  const r = circleSize / 2;
  const dx = x - pos.x;
  const dy = y - pos.y;
  if (dx * dx + dy * dy <= r * r) return index;
  return null;
}

// Date <-> index helpers for the visualisation.
export function indexToCircleDate(
  index: number,
  birthDate: ISODate,
  totalDays: number,
): ISODate | null {
  return indexToDate(index, birthDate, totalDays);
}

export function circleDateToIndex(
  date: ISODate,
  birthDate: ISODate,
  horizonDate: ISODate,
): number | null {
  return dateToIndex(date, birthDate, horizonDate);
}

export function daysInHorizon(birthDate: ISODate, horizonDate: ISODate): number {
  return daysBetween(birthDate, horizonDate);
}

export function addCalendarDays(date: ISODate, days: number): ISODate | null {
  return addDays(date, days);
}
