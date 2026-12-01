"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import type { Person, VisualisationSettings } from "@/lib/calendar/types";
import { useCalendar } from "@/hooks/useCalendar";
import { computeLayout, hitTest } from "@/lib/rendering/layout";
import { CanvasRenderer } from "@/lib/rendering/renderer";

export function DaysCanvas({ person, settings, width, height, onDateSelect, selectedDate, eventDates = [] }: {person: Person; settings: VisualisationSettings; width: number; height: number; onDateSelect?: (date: string) => void; selectedDate?: string | null; eventDates?: string[]}) {
  const ref = useRef<HTMLCanvasElement>(null);
  const { circles, totalDays, dateToCircleIndex, circleIndexToDate } = useCalendar({person, settings});
  const [hover, setHover] = useState<number | null>(null);
  const layout = useMemo(() => computeLayout({width,height,circleSize:3,circleSpacing:2,padding:8,totalDays}), [width,height,totalDays]);
  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const renderer = new CanvasRenderer();
    renderer.mount(canvas);
    const dpr = Math.min(window.devicePixelRatio || 1,2);
    canvas.width = width*dpr; canvas.height = layout.fieldHeight*dpr;
    const ctx = canvas.getContext("2d")!;
    ctx.scale(dpr,dpr);
    const dates = new Set(eventDates);
    renderer.render(ctx, {layout,circles:circles.map(c=>dates.has(c.date)?{...c,eventIds:["event"]}:c),palette:{background:settings.backgroundColour,elapsed:settings.elapsedCircleColour,future:settings.futureCircleColour,today:settings.todayAccent,beforeBirth:"#ddd",event:"#b98548"},hoveredIndex:hover,selectedIndex:selectedDate?dateToCircleIndex(selectedDate):null,showBirthMarkers:false,showTodayMarker:true,devicePixelRatio:dpr});
    return () => renderer.unmount();
  }, [circles,layout,width,settings,hover,selectedDate,dateToCircleIndex,eventDates]);
  return <canvas ref={ref} tabIndex={0} role="img" aria-label="Your life in days. Select a dot to explore a date. Use arrow keys to move through days." style={{width,height:layout.fieldHeight,display:"block",maxWidth:"100%"}} onMouseMove={e=>{const r=e.currentTarget.getBoundingClientRect();setHover(hitTest(e.clientX-r.left,e.clientY-r.top,layout,totalDays));}} onMouseLeave={()=>setHover(null)} onClick={e=>{const r=e.currentTarget.getBoundingClientRect();const i=hitTest(e.clientX-r.left,e.clientY-r.top,layout,totalDays);if(i!==null)onDateSelect?.(circleIndexToDate(i)!);}} onKeyDown={e=>{const offset:Record<string,number>={ArrowRight:1,ArrowLeft:-1,ArrowDown:layout.columns,ArrowUp:-layout.columns};if(e.key in offset){e.preventDefault();const i=selectedDate?dateToCircleIndex(selectedDate)??0:0;onDateSelect?.(circleIndexToDate(Math.max(0,Math.min(totalDays-1,i+offset[e.key])))!);}}}/>;
}
