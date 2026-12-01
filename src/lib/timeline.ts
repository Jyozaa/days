import { addYears, daysBetween } from "./calendar";
export function timelineRange(birth: string, years: number, dates: string[]) {
  const end = addYears(birth, years)!;
  const start = dates.reduce((a, b) => (b < a ? b : a), birth);
  return { start, end, total: daysBetween(start, end) };
}
export function gridLayout(width: number, total: number) {
  const columns = Math.max(1, Math.floor((width + 8) / 18));
  return {
    columns,
    pitch: (width + 8) / columns,
    rows: Math.ceil(total / columns),
  };
}
export function position(index: number, columns: number, pitch: number) {
  return { x: (index % columns) * pitch, y: Math.floor(index / columns) * 18 };
}
export function hitDay(
  x: number,
  y: number,
  columns: number,
  pitch: number,
  total: number,
  eventIndices: Set<number>,
) {
  const col = Math.floor(x / pitch),
    row = Math.floor(y / 18),
    i = row * columns + col;
  if (col < 0 || col >= columns || row < 0 || i >= total) return null;
  const dx = x - col * pitch - 5,
    dy = y - row * 18 - 5;
  return (
    eventIndices.has(i)
      ? Math.abs(dx) <= 5 && Math.abs(dy) <= 5
      : dx * dx + dy * dy <= 25
  )
    ? i
    : null;
}
