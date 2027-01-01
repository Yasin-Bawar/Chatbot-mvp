import { partOf } from "@/lib/visuals/parts";
import type { SimType } from "@/lib/visuals/types";
import { text } from "./canvas";
import type { SimProps } from "./types";

/** A place on a drawn picture that the student can tap. */
export interface Zone {
  id: string;
  x: number;
  y: number;
  r: number;
}

/** The names on a drawn picture. Pointed-out ones are coloured and pulse; every one can be tapped. */
export function tagger(ctx: CanvasRenderingContext2D, type: SimType, now: SimProps, zones: Zone[], time: number) {
  zones.length = 0;
  return (id: string, x: number, y: number, at?: { x: number; y: number; r?: number }) => {
    const name = partOf(type, id)?.fa ?? id;
    const on = now.sel.includes(id);
    if (at) {
      zones.push({ id, x: at.x, y: at.y, r: at.r ?? 30 });
      if (on) {
        ctx.save();
        ctx.strokeStyle = now.accent;
        ctx.lineWidth = 3;
        ctx.globalAlpha = 0.85 - 0.5 * ((time * 0.9) % 1);
        ctx.beginPath();
        ctx.arc(at.x, at.y, (at.r ?? 30) * (0.75 + 0.35 * ((time * 0.9) % 1)), 0, 7);
        ctx.stroke();
        ctx.restore();
      }
    }
    if (!now.names && !on) return;
    // Names stay inside the picture.
    ctx.save();
    ctx.font = `700 13px "Vazirmatn Variable", Tahoma, sans-serif`;
    const half = ctx.measureText(name).width / 2 + 10;
    ctx.restore();
    const w = ctx.canvas.clientWidth;
    const h = ctx.canvas.clientHeight;
    const tx = Math.min(w - half, Math.max(half, x));
    const ty = Math.min(h - 14, Math.max(14, y));
    text(ctx, name, tx, ty, { size: 13, weight: 700, color: on ? "#fff" : "#1e293b", bg: on ? now.accent : "rgba(255,255,255,0.9)" });
    zones.push({ id, x: tx, y: ty, r: Math.max(20, half * 0.8) });
  };
}

/** Which part was tapped: the nearest one the finger is inside of. */
export function tapped(zones: Zone[], e: React.MouseEvent<HTMLCanvasElement>): string | null {
  const box = e.currentTarget.getBoundingClientRect();
  const [x, y] = [e.clientX - box.left, e.clientY - box.top];
  const hits = zones.map((z) => ({ id: z.id, d: Math.hypot(z.x - x, z.y - y) / z.r })).filter((z) => z.d <= 1);
  return hits.sort((a, b) => a.d - b.d)[0]?.id ?? null;
}
