import type { CircleState } from "@/lib/calendar/types";
import type { LayoutResult } from "./layout";

export interface Palette {
  background: string;
  elapsed: string;
  future: string;
  today: string;
  beforeBirth: string;
  event: string;
}

export interface RenderContext {
  layout: LayoutResult;
  circles: CircleState[]; // sparse: only circles needing per-circle state
  palette: Palette;
  hoveredIndex: number | null;
  selectedIndex: number | null;
  showBirthMarkers: boolean;
  showTodayMarker: boolean;
  devicePixelRatio: number;
}

export class CanvasRenderer {
  private canvas: HTMLCanvasElement | null = null;
  private ctx: CanvasRenderingContext2D | null = null;
  private offscreen: HTMLCanvasElement | null = null;
  private octx: CanvasRenderingContext2D | null = null;
  private width = 0;
  private height = 0;
  private dpr = 1;
  private dirty = true;

  mount(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    this.ctx = canvas.getContext("2d", { alpha: false });
    this.offscreen = document.createElement("canvas");
    this.octx = this.offscreen.getContext("2d", { alpha: false });
  }

  unmount() {
    this.canvas = null;
    this.ctx = null;
    this.offscreen = null;
    this.octx = null;
    this.dirty = true;
  }

  resize(width: number, height: number, devicePixelRatio: number) {
    this.width = width;
    this.height = height;
    this.dpr = Math.max(1, Math.min(devicePixelRatio, 2)); // cap to avoid huge backing stores
    this.dirty = true;
  }

  private setSize(canvas: HTMLCanvasElement | null, w: number, h: number) {
    if (!canvas) return;
    const dw = Math.max(1, Math.round(w * this.dpr));
    const dh = Math.max(1, Math.round(h * this.dpr));
    canvas.width = dw;
    canvas.height = dh;
    canvas.style.width = `${w}px`;
    canvas.style.height = `${h}px`;
    const ctx = canvas.getContext("2d");
    if (ctx) ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
  }

  private drawCircle(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    r: number,
    fill: string,
  ) {
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fillStyle = fill;
    ctx.fill();
  }

  // Draw the complete static field (all circles) to the offscreen cache.
  private renderStatic(ctx: CanvasRenderingContext2D, c: RenderContext) {
    const { layout, circles, palette } = c;
    const r = layout.circleSize / 2;
    const byIndex = new Map<number, CircleState>();
    for (const crc of circles) byIndex.set(crc.index, crc);

    for (let i = 0; i < layout.positions.length; i++) {
      const pos = layout.positions[i];
      const state = byIndex.get(i);
      const fill = state ? circleFill(state, palette) : palette.future;
      this.drawCircle(ctx, pos.x, pos.y, r, fill);
    }
  }

  // Draw the dynamic overlay (hover ring, selection ring, today marker) on top.
  render(ctx: CanvasRenderingContext2D, c: RenderContext) {
    const { layout, palette } = c;
    const r = layout.circleSize / 2;

    // Background.
    ctx.fillStyle = palette.background;
    ctx.fillRect(0, 0, this.width || layout.fieldWidth, this.height || layout.fieldHeight);

    // Static layer: rebuild when inputs change.
    if (this.dirty || !this.offscreen) {
      this.setSize(this.offscreen, this.width || layout.fieldWidth, this.height || layout.fieldHeight);
      const oc = this.octx!;
      oc.fillStyle = palette.background;
      oc.fillRect(0, 0, layout.fieldWidth, layout.fieldHeight);
      this.renderStatic(oc, c);
      this.dirty = false;
    }

    ctx.drawImage(this.offscreen!, 0, 0, this.offscreen!.width / this.dpr, this.offscreen!.height / this.dpr);

    // Highlight hovered / selected circles.
    const highlight = c.hoveredIndex ?? c.selectedIndex;
    if (highlight !== null && highlight >= 0 && highlight < layout.positions.length) {
      const pos = layout.positions[highlight];
      const state = c.circles.find((crc) => crc.index === highlight);
      ctx.beginPath();
      ctx.arc(pos.x, pos.y, r + 2, 0, Math.PI * 2);
      ctx.strokeStyle = state ? circleFill(state, palette) : palette.today;
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }
  }

  markDirty() {
    this.dirty = true;
  }
}

function circleFill(state: CircleState, p: Palette): string {
  if (state.eventIds.length) return p.event;
  switch (state.state) {
    case "elapsed":
      return p.elapsed;
    case "today":
      return p.today;
    case "future":
      return p.future;
    case "before-birth":
      return p.beforeBirth;
    default:
      return p.future;
  }
}
