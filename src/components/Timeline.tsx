"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  addDays,
  daysBetween,
  todayInTimezone,
  computeLifespan,
} from "@/lib/calendar";
import MediaGallery from "./MediaGallery";
import { groupEvents, type TimelineEvent } from "@/lib/events";
import { gridLayout, hitDay, position, timelineRange } from "@/lib/timeline";
const CHUNK = 36; // 648px chunks; backing stores exist only near the viewport.
function label(date: string) {
  return new Date(date + "T12:00:00Z").toLocaleDateString("en-GB", {
    timeZone: "UTC",
    day: "numeric",
    month: "long",
    year: "numeric",
  });
}
function Chunk({
  row,
  count,
  width,
  columns,
  pitch,
  start,
  birth,
  today,
  total,
  eventIndices,
  onPoint,
}: {
  row: number;
  count: number;
  width: number;
  columns: number;
  pitch: number;
  start: string;
  birth: string;
  today: string;
  total: number;
  eventIndices: Set<number>;
  onPoint: (i: number, x: number, y: number, click: boolean) => void;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current!;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) {
          canvas.width = 1;
          canvas.height = 1;
          return;
        }
        const dpr = Math.min(devicePixelRatio || 1, 2);
        canvas.width = Math.ceil(width * dpr);
        canvas.height = count * 18 * dpr;
        const ctx = canvas.getContext("2d")!;
        ctx.scale(dpr, dpr);
        const birthIndex = daysBetween(start, birth),
          todayIndex = daysBetween(start, today);
        for (
          let i = row * columns;
          i < Math.min(total, (row + count) * columns);
          i++
        ) {
          const p = position(i, columns, pitch),
            y = p.y - row * 18;
          ctx.fillStyle =
            i === todayIndex
              ? "#FB923C"
              : eventIndices.has(i)
                ? "#262626"
                : i < birthIndex
                  ? "#dedede"
                  : i < todayIndex
                    ? "#BFBFBF"
                    : "#F4F4F5";
          if (eventIndices.has(i)) {
            ctx.fillStyle = "#262626";
            ctx.fillRect(p.x, y, 10, 10);
            if (i === todayIndex) {
              ctx.strokeStyle = "#FB923C";
              ctx.lineWidth = 1;
              ctx.strokeRect(p.x + 0.5, y + 0.5, 9, 9);
            }
          } else {
            ctx.beginPath();
            ctx.arc(p.x + 5, y + 5, 5, 0, Math.PI * 2);
            ctx.fill();
          }
        }
      },
      { rootMargin: "700px" },
    );
    observer.observe(canvas);
    return () => observer.disconnect();
  }, [
    row,
    count,
    width,
    columns,
    pitch,
    start,
    birth,
    today,
    total,
    eventIndices,
  ]);
  function point(e: React.MouseEvent<HTMLCanvasElement>, click: boolean) {
    const r = e.currentTarget.getBoundingClientRect();
    const i = hitDay(
      e.clientX - r.left,
      e.clientY - r.top + row * 18,
      columns,
      pitch,
      total,
      eventIndices,
    );
    e.currentTarget.style.cursor =
      i !== null && eventIndices.has(i) ? "pointer" : "default";
    onPoint(i ?? -1, e.clientX, e.clientY, click);
  }
  return (
    <canvas
      ref={ref}
      aria-hidden="true"
      style={{ display: "block", width, height: count * 18 }}
      onPointerMove={(e) => {
        if (e.pointerType === "mouse") point(e, false);
      }}
      onPointerLeave={() => onPoint(-1, 0, 0, false)}
      onClick={(e) => point(e, true)}
    />
  );
}
export default function Timeline({
  birth,
  years,
  timezone,
  events,
  initialToday,
}: {
  birth: string;
  years: number;
  timezone: string;
  events: TimelineEvent[];
  initialToday: string;
}) {
  const [today, setToday] = useState(initialToday),
    [width, setWidth] = useState(0),
    [hover, setHover] = useState<{ i: number; x: number; y: number } | null>(
      null,
    ),
    [selected, setSelected] = useState<number | null>(null),
    [focus, setFocus] = useState(0);
  const field = useRef<HTMLDivElement>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const range = useMemo(
    () =>
      timelineRange(
        birth,
        years,
        events.map((e) => e.date),
      ),
    [birth, years, events],
  );
  const grouped = useMemo(() => groupEvents(events), [events]);
  const eventIndices = useMemo(
    () => new Set(events.map((e) => daysBetween(range.start, e.date))),
    [events, range.start],
  );
  const { columns, pitch, rows } = gridLayout(width, range.total);
  const calc = computeLifespan(birth, today, years);
  useEffect(() => {
    const observer = new ResizeObserver(([e]) => setWidth(e.contentRect.width));
    observer.observe(field.current!);
    return () => observer.disconnect();
  }, []);
  useEffect(() => {
    const tick = () => setToday(todayInTimezone(timezone));
    const timer = setInterval(tick, 60000);
    window.addEventListener("focus", tick);
    document.addEventListener("visibilitychange", tick);
    return () => {
      clearInterval(timer);
      window.removeEventListener("focus", tick);
      document.removeEventListener("visibilitychange", tick);
    };
  }, [timezone]);
  function scrollDay(i: number) {
    const y =
      field.current!.getBoundingClientRect().top +
      window.scrollY +
      position(i, columns, pitch).y;
    window.scrollTo({
      top: y - innerHeight / 2,
      behavior: matchMedia("(prefers-reduced-motion: reduce)").matches
        ? "instant"
        : "smooth",
    });
  }
  function point(i: number, x: number, y: number, click: boolean) {
    if (click) {
      if (!eventIndices.has(i)) return;
      setHover(null);
      setFocus(i);
      setSelected(i);
      dialog.current?.showModal();
    } else setHover(i < 0 ? null : { i, x, y });
  }
  const current = hover ? addDays(range.start, hover.i)! : null,
    chosen = selected === null ? null : addDays(range.start, selected)!;
  return (
    <>
      <header className="header">
        <h1>days.</h1>
        <p>
          A representation of my life, one day at a time, assuming I live to{" "}
          {years}. Darker circles represent days lived, lighter circles
          represent days ahead, and black squares mark moments worth
          remembering.{" "}
          <button
            className="inline"
            onClick={() => {
              const i = daysBetween(range.start, today);
              if (i >= 0 && i < range.total) {
                setFocus(i);
                scrollDay(i);
              }
            }}
          >
            Scroll to today
          </button>
          .
        </p>
        <div className="progress">
          <div
            className="bar"
            role="progressbar"
            aria-label="Life complete"
            aria-valuenow={Number((calc.elapsedPercentage * 100).toFixed(2))}
            aria-valuemin={0}
            aria-valuemax={100}
          >
            <div style={{ width: `${calc.elapsedPercentage * 100}%` }} />
          </div>
          <h2>Life {(calc.elapsedPercentage * 100).toFixed(2)}% complete</h2>
        </div>
      </header>
      <div
        ref={field}
        className="timeline"
        tabIndex={0}
        role="group"
        aria-label="Life calendar. Arrow keys navigate days. Enter opens event details."
        onKeyDown={(e) => {
          const move: Record<string, number> = {
            ArrowRight: 1,
            ArrowLeft: -1,
            ArrowDown: columns,
            ArrowUp: -columns,
          };
          if (e.key in move || e.key === "Home" || e.key === "End") {
            e.preventDefault();
            const next =
              e.key === "Home"
                ? 0
                : e.key === "End"
                  ? range.total - 1
                  : Math.max(0, Math.min(range.total - 1, focus + move[e.key]));
            setFocus(next);
            scrollDay(next);
          }
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            if (eventIndices.has(focus)) {
              setSelected(focus);
              dialog.current?.showModal();
            }
          }
        }}
      >
        {width > 0 &&
          Array.from({ length: Math.ceil(rows / CHUNK) }, (_, n) => (
            <Chunk
              key={n}
              row={n * CHUNK}
              count={Math.min(CHUNK, rows - n * CHUNK)}
              width={width}
              columns={columns}
              pitch={pitch}
              start={range.start}
              birth={birth}
              today={today}
              total={range.total}
              eventIndices={eventIndices}
              onPoint={point}
            />
          ))}
        <span
          className="keyboard-marker"
          style={{
            left: position(focus, columns, pitch).x - 3,
            top: position(focus, columns, pitch).y - 3,
          }}
        />
        <span className="sr-only" aria-live="polite">
          {label(addDays(range.start, focus)!)}
          {(grouped.get(addDays(range.start, focus)!) || []).map(
            (e) => " " + e.title,
          )}
        </span>
      </div>
      {current && hover && (
        <div
          role="tooltip"
          className="tooltip"
          style={{
            left: Math.max(
              8,
              Math.min(
                hover.x + 12,
                (typeof window !== "undefined" ? window.innerWidth : 390) - 288,
              ),
            ),
            top: Math.max(
              8,
              Math.min(
                hover.y + 16,
                (typeof window !== "undefined" ? window.innerHeight : 844) -
                  190,
              ),
            ),
          }}
        >
          <time>{label(current)}</time>
          {grouped.get(current)?.map((e) => (
            <div key={e.id}>
              <strong>{e.title}</strong>
              {e.description && (
                <p>
                  {e.description.slice(0, 160)}
                  {e.description.length > 160 ? "…" : ""}
                </p>
              )}
            </div>
          ))}
        </div>
      )}
      <dialog
        ref={dialog}
        aria-label="Event details"
        onClose={() => {
          setSelected(null);
          field.current?.focus({ preventScroll: true });
        }}
        onClick={(e) => {
          if (e.target === e.currentTarget) dialog.current?.close();
        }}
      >
        <button className="close" onClick={() => dialog.current?.close()}>
          Close
        </button>
        {chosen && (
          <>
            <h2>{label(chosen)}</h2>
            {grouped.get(chosen)?.length &&
              grouped.get(chosen)!.map((e) => (
                <article key={e.id}>
                  <h3>{e.title}</h3>
                  {e.description && <p>{e.description}</p>}
                  <MediaGallery media={e.media ?? []} />
                  {e.url && (
                    <a href={e.url} target="_blank" rel="noopener noreferrer">
                      Read more
                    </a>
                  )}
                </article>
              ))}
          </>
        )}
      </dialog>
    </>
  );
}
