import type { Position } from "geojson";
import { DARI_RIVER } from "@/lib/visuals/geo";
import { smoothRing, type Line, type Ring, type River, type WorldMap } from "./map-data";

/**
 * Draws maps on canvases that are wrapped around the globe: the whole Earth, a sharper
 * piece around the place the camera looks at, and see-through layers with old empires
 * and the teacher's own areas.
 */

export type View = "satellite" | "map";
export type Borders = "today" | "faded" | "none";

/** A piece of the map in degrees. */
export interface Box {
  w: number;
  e: number;
  s: number;
  n: number;
}
export const WORLD: Box = { w: -180, e: 180, s: -90, n: 90 };

// Map look: one sand tone for land, the geography teal for the main country.
const OCEAN = "#21476d";
const LAND = "#f1ead8";
export const MAIN = "#0d9488";
export const OTHER = "#99d8cf";

export interface BaseMap {
  view: View;
  borders: Borders;
  /** Country name → colour. */
  highlighted: ReadonlyMap<string, string>;
  /** Index of the country the student picked (-1 for none). */
  selected: number;
  rivers: River[];
  photo: HTMLImageElement | null;
}

export interface Shape {
  color: string;
  rings: Ring[];
  /** Lines to draw as the edge instead of the rings (groups of countries). */
  edge?: Line[];
  dashed?: Line[];
  /** Keep only the outer edge of the rings (groups of provinces). */
  merge?: boolean;
  /** Hand-drawn: dashed edge, cut at the coast. */
  sketch?: { water: boolean };
  /** From a time when the Durand Line existed: no solid edge along it. */
  modern?: boolean;
}

class Pen {
  readonly ctx: CanvasRenderingContext2D;
  readonly W: number;
  readonly H: number;
  constructor(
    readonly canvas: HTMLCanvasElement,
    readonly box: Box,
  ) {
    this.ctx = canvas.getContext("2d")!;
    this.W = canvas.width;
    this.H = canvas.height;
    this.ctx.lineJoin = "round";
    this.ctx.lineCap = "round";
  }
  x = (lon: number) => ((lon - this.box.w) / (this.box.e - this.box.w)) * this.W;
  y = (lat: number) => ((this.box.n - lat) / (this.box.n - this.box.s)) * this.H;

  /** Adds closed lines to a new path; pieces across ±180° are drawn on both sides. */
  trace(rings: readonly Ring[]) {
    const { ctx, box } = this;
    ctx.beginPath();
    for (const ring of rings) {
      if (ring.n < box.s || ring.s > box.n) continue;
      for (const shift of [0, 360, -360]) {
        if (ring.e + shift < box.w || ring.w + shift > box.e) continue;
        ring.points.forEach(([lon, lat], i) =>
          i === 0 ? ctx.moveTo(this.x(lon + shift), this.y(lat)) : ctx.lineTo(this.x(lon + shift), this.y(lat)),
        );
        ctx.closePath();
      }
    }
  }

  /** Adds open lines to a new path. */
  traceLines(lines: readonly Line[]) {
    const { ctx, box } = this;
    ctx.beginPath();
    for (const line of lines) {
      for (const shift of box.w < -180 || box.e > 180 ? [0, 360, -360] : [0]) {
        let prev: Position | null = null;
        for (const p of line) {
          const jump = !prev || Math.abs(p[0] - prev[0]) > 180;
          if (jump) ctx.moveTo(this.x(p[0] + shift), this.y(p[1]));
          else ctx.lineTo(this.x(p[0] + shift), this.y(p[1]));
          prev = p;
        }
      }
    }
  }

  /** Removes what was drawn along the Durand Line; the dashed line under it shows instead. */
  openDurand(world: WorldMap) {
    this.ctx.globalCompositeOperation = "destination-out";
    this.traceLines(world.durand);
    this.stroke("#000", (0.42 / (this.box.e - this.box.w)) * this.W);
    this.ctx.globalCompositeOperation = "source-over";
  }

  stroke(color: string, width: number, dash: number[] = []) {
    this.ctx.setLineDash(dash);
    this.ctx.strokeStyle = color;
    this.ctx.lineWidth = width;
    this.ctx.stroke();
    this.ctx.setLineDash([]);
  }
}

/** Paints today's world (or a piece of it). `unit` is the width of a thin line in pixels. */
export function paintBase(canvas: HTMLCanvasElement, box: Box, unit: number, world: WorldMap, map: BaseMap) {
  const pen = new Pen(canvas, box);
  const { ctx, W, H } = pen;
  const satellite = map.view === "satellite" && map.photo !== null;
  ctx.clearRect(0, 0, W, H);
  if (satellite) {
    const photo = map.photo!;
    const kx = photo.naturalWidth / 360;
    const ky = photo.naturalHeight / 180;
    for (const shift of [0, 360, -360]) {
      // The part of the photo that falls into the box, for boxes across ±180° too.
      const w = Math.max(box.w, -180 + shift);
      const e = Math.min(box.e, 180 + shift);
      if (e <= w) continue;
      ctx.drawImage(
        photo,
        (w - shift + 180) * kx,
        (90 - box.n) * ky,
        (e - w) * kx,
        (box.n - box.s) * ky,
        pen.x(w),
        0,
        pen.x(e) - pen.x(w),
        H,
      );
    }
  } else {
    ctx.fillStyle = OCEAN;
    ctx.fillRect(0, 0, W, H);
  }

  // Grid lines every 15°.
  ctx.beginPath();
  for (let lon = Math.ceil(box.w / 15) * 15; lon <= box.e; lon += 15) {
    ctx.moveTo(pen.x(lon), 0);
    ctx.lineTo(pen.x(lon), H);
  }
  for (let lat = Math.max(-75, Math.ceil(box.s / 15) * 15); lat <= Math.min(75, box.n); lat += 15) {
    ctx.moveTo(0, pen.y(lat));
    ctx.lineTo(W, pen.y(lat));
  }
  pen.stroke(satellite ? "rgba(255,255,255,0.06)" : "rgba(255,255,255,0.05)", unit);

  const rivers = () => {
    for (const river of map.rivers) {
      pen.traceLines(river.lines.map((line) => line.map(([lat, lon]) => [lon, lat])));
      pen.stroke(satellite ? "rgba(147, 197, 253, 0.85)" : "rgba(59, 130, 246, 0.55)", (river.name in DARI_RIVER ? 1.6 : 1) * unit);
    }
  };
  const fill = (index: number, color: string, alpha: number) => {
    pen.trace(world.rings[index]);
    ctx.globalAlpha = alpha;
    ctx.fillStyle = color;
    ctx.fill("evenodd");
    ctx.globalAlpha = 1;
  };
  const strength = map.borders === "today" ? 1 : map.borders === "faded" ? 0.4 : 0;
  const allBorders = () => {
    if (!strength) return;
    ctx.globalAlpha = strength;
    pen.traceLines(world.borders);
    pen.stroke(satellite ? "rgba(255,255,255,0.5)" : "rgba(60,50,30,0.42)", 0.95 * unit);
    ctx.globalAlpha = 1;
  };

  if (satellite) {
    rivers();
    allBorders();
  } else {
    world.names.forEach((name, i) => fill(i, name === "Antarctica" ? "#f1f5f9" : LAND, 1));
    allBorders();
    rivers();
  }
  if (map.highlighted.size) {
    world.names.forEach((name, i) => {
      const color = map.highlighted.get(name);
      if (!color) return;
      if (satellite) fill(i, color === OTHER ? MAIN : color, color === MAIN ? 0.55 : 0.35);
      else fill(i, color, 1);
    });
    pen.traceLines(world.edgesOf(new Set(map.highlighted.keys())));
    pen.stroke("#ffffff", 2 * unit);
  }
  if (strength) {
    // The Durand Line: dashed, so that it does not look like an ordinary border.
    ctx.globalAlpha = strength;
    pen.traceLines(world.durand);
    pen.stroke(satellite || map.highlighted.has("Afghanistan") ? "#ffffff" : "#7c2d12", 1.7 * unit, [4.5 * unit, 4 * unit]);
    ctx.globalAlpha = 1;
  }
  if (map.selected >= 0) {
    pen.trace(world.rings[map.selected]);
    ctx.fillStyle = "rgba(250, 204, 21, 0.3)";
    ctx.fill("evenodd");
    pen.stroke("#facc15", 2.6 * unit);
  }
}

/** Paints coloured areas on a see-through canvas. */
export function paintShapes(canvas: HTMLCanvasElement, box: Box, unit: number, world: WorldMap, view: View, shapes: readonly Shape[]) {
  const pen = new Pen(canvas, box);
  const { ctx, W, H } = pen;
  ctx.clearRect(0, 0, W, H);
  const layer = () => {
    const c = document.createElement("canvas");
    c.width = W;
    c.height = H;
    return new Pen(c, box);
  };
  for (const shape of shapes) {
    if (shape.sketch) {
      const p = layer();
      p.trace(shape.rings);
      p.ctx.globalAlpha = 0.45;
      p.ctx.fillStyle = shape.color;
      p.ctx.fill("evenodd");
      p.ctx.globalAlpha = 1;
      p.stroke("#ffffff", 3.2 * unit);
      p.stroke(shape.color, 2.2 * unit, [6 * unit, 5 * unit]);
      if (!shape.sketch.water) {
        p.trace(world.rings.flat());
        p.ctx.globalCompositeOperation = "destination-in";
        p.ctx.fillStyle = "#000";
        p.ctx.fill("evenodd");
      }
      ctx.drawImage(p.canvas, 0, 0);
      continue;
    }

    // Like a school atlas: a light fill, with a stronger band along the inside of the edge.
    pen.trace(shape.rings);
    ctx.globalAlpha = view === "satellite" ? 0.4 : 0.46;
    ctx.fillStyle = shape.color;
    ctx.fill(shape.merge ? "nonzero" : "evenodd");
    ctx.globalAlpha = 1;
    if (shape.edge) {
      pen.traceLines(shape.edge);
      pen.stroke("rgba(255,255,255,0.95)", 3.4 * unit);
      pen.stroke(shape.color, 1.9 * unit);
      if (shape.dashed?.length) {
        pen.traceLines(shape.dashed);
        pen.stroke("#ffffff", 1.9 * unit, [4.5 * unit, 4 * unit]);
      }
      continue;
    }
    const p = layer();
    p.trace(shape.rings);
    p.stroke(shape.color, 13 * unit);
    p.ctx.globalCompositeOperation = "destination-in"; // keep the inner half of the band
    p.ctx.fillStyle = "#000";
    p.ctx.fill(shape.merge ? "nonzero" : "evenodd");
    if (!shape.merge) {
      ctx.globalAlpha = 0.38;
      ctx.drawImage(p.canvas, 0, 0);
      ctx.globalAlpha = 1;
      const edge = layer();
      edge.trace(shape.rings);
      edge.stroke("rgba(255,255,255,0.95)", 3.4 * unit);
      edge.stroke(shape.color, 1.9 * unit);
      if (shape.modern) edge.openDurand(world);
      ctx.drawImage(edge.canvas, 0, 0);
      continue;
    }
    // Provinces: thin lines between them, one strong line around the group.
    const inside = layer();
    inside.trace(shape.rings);
    inside.stroke("rgba(255,255,255,0.7)", 0.9 * unit);
    inside.openDurand(world);
    ctx.drawImage(inside.canvas, 0, 0);
    for (const [color, width] of [
      ["#ffffff", 4.4],
      [shape.color, 2.8],
    ] as const) {
      const edge = layer();
      edge.trace(shape.rings);
      edge.stroke(color, width * unit);
      edge.ctx.globalCompositeOperation = "destination-out";
      edge.ctx.fill("nonzero");
      edge.stroke("#000", 0.6 * unit); // no hairlines between neighbours
      edge.openDurand(world);
      ctx.drawImage(edge.canvas, 0, 0);
    }
  }
  if (shapes.some((s) => s.modern || s.merge)) {
    // On top of the colours, so that it stays easy to see.
    pen.traceLines(world.durand);
    pen.stroke(view === "satellite" ? "#ffffff" : "#7c2d12", 1.8 * unit, [4.5 * unit, 4 * unit]);
  }
}

/** Thin lines and no fill: the 34 provinces. */
export function paintLines(canvas: HTMLCanvasElement, box: Box, unit: number, world: WorldMap, view: View, rings: readonly Ring[]) {
  const pen = new Pen(canvas, box);
  pen.trace(rings);
  pen.stroke(view === "satellite" ? "rgba(255,255,255,0.75)" : "rgba(15,80,75,0.65)", 1.1 * unit);
  pen.openDurand(world);
}

export function sketchShape(points: readonly [number, number][], color: string, water: boolean): Shape {
  return { color, rings: [smoothRing(points)], sketch: { water } };
}

/** The smallest box around the rings, with some room at the edges. */
export function boundsOf(rings: readonly Ring[], room = 1.5): Box | null {
  let w = Infinity;
  let e = -Infinity;
  let s = Infinity;
  let n = -Infinity;
  for (const r of rings) {
    w = Math.min(w, r.w);
    e = Math.max(e, r.e);
    s = Math.min(s, r.s);
    n = Math.max(n, r.n);
  }
  if (!Number.isFinite(w)) return null;
  if (e - w > 300) return { w: -180, e: 180, s: Math.max(-90, s - room), n: Math.min(90, n + room) };
  return { w: w - room, e: e + room, s: Math.max(-90, s - room), n: Math.min(90, n + room) };
}
