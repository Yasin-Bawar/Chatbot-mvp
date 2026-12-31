import type { Feature, Geometry, MultiPolygon, Polygon, Position } from "geojson";
import type { GeometryCollection, Topology } from "topojson-specification";
import type { HistoryFrame } from "@/lib/visuals/history";

/**
 * Map data for the globe, loaded once and shared: today's countries (Natural Earth
 * 1:50m, world-atlas), rivers, the 34 provinces of Afghanistan (Natural Earth) and
 * the old borders of empires (Cliopatria; see scripts/build-history.mjs).
 */

export type CountryFeature = Feature<Polygon | MultiPolygon, { name: string }>;
export type River = { name: string; lines: [number, number][][] };
export type Line = Position[];
export interface Province {
  name: string;
  fa: string;
  centre: string;
  label: [number, number];
  /** [lon, lat] × 100, flat. */
  rings: number[][];
}
export interface EmpireMaps {
  id: string;
  frames: HistoryFrame[];
}

/** One closed line in degrees, with its bounds. */
export interface Ring {
  points: Position[];
  w: number;
  e: number;
  s: number;
  n: number;
}

export interface WorldMap {
  countries: CountryFeature[];
  /** Rings of each country (same order as `countries`), ready to fill with the even-odd rule. */
  rings: Ring[][];
  names: string[];
  /** Every border and coast, except the Durand Line. */
  borders: Line[];
  /** The line between Afghanistan and Pakistan, which is drawn dashed. */
  durand: Line[];
  /** The outer edge of a group of countries, without the Durand Line. */
  edgeOf: (names: ReadonlySet<string>) => Line[];
  /** The edges of each country of a group, without the Durand Line. */
  edgesOf: (names: ReadonlySet<string>) => Line[];
}

export function polygonsOf(geometry: Geometry): Position[][][] {
  if (geometry.type === "Polygon") return [geometry.coordinates];
  if (geometry.type === "MultiPolygon") return geometry.coordinates;
  return [];
}

/** Longitudes made continuous (no jump at ±180°), so rings can be filled. */
export function unwrap(ring: Position[]): Position[] {
  const out: Position[] = [];
  let offset = 0;
  let prev = ring[0]?.[0] ?? 0;
  for (const [lon, lat] of ring) {
    if (lon - prev > 180) offset -= 360;
    else if (prev - lon > 180) offset += 360;
    prev = lon;
    out.push([lon + offset, lat]);
  }
  return out;
}

export function makeRing(points: Position[]): Ring {
  let w = Infinity;
  let e = -Infinity;
  let s = Infinity;
  let n = -Infinity;
  for (const [lon, lat] of points) {
    if (lon < w) w = lon;
    if (lon > e) e = lon;
    if (lat < s) s = lat;
    if (lat > n) n = lat;
  }
  return { points, w, e, s, n };
}

/** The compact rings of the history and province files, in degrees. */
export function unpackRings(rings: number[][]): Ring[] {
  return rings.map((flat) => {
    const points: Position[] = [];
    for (let i = 0; i < flat.length; i += 2) points.push([flat[i] / 100, flat[i + 1] / 100]);
    return makeRing(points);
  });
}

const DURAND = new Set(["Afghanistan", "Pakistan"]);

let world: Promise<WorldMap> | null = null;
export function loadWorld(): Promise<WorldMap> {
  world ??= Promise.all([import("topojson-client"), import("world-atlas/countries-50m.json")]).then(([{ feature, mesh }, atlas]) => {
    type Properties = { name: string };
    const topology = (atlas.default ?? atlas) as unknown as Topology<{ countries: GeometryCollection<Properties> }>;
    const object = topology.objects.countries;
    const countries = feature(topology, object).features as CountryFeature[];
    const nameOf = (g: unknown) => (g as { properties?: Properties }).properties?.name ?? "";
    const isDurand = (a: string, b: string) => a !== b && DURAND.has(a) && DURAND.has(b);
    const lines = (keep: (a: string, b: string) => boolean): Line[] =>
      mesh(topology, object, (a, b) => keep(nameOf(a), nameOf(b))).coordinates;
    return {
      countries,
      rings: countries.map((f) => polygonsOf(f.geometry).flatMap((polygon) => polygon.map((ring) => makeRing(unwrap(ring))))),
      names: countries.map((c) => c.properties.name),
      borders: lines((a, b) => !isDurand(a, b)),
      durand: lines(isDurand),
      edgeOf: (names) => lines((a, b) => (a === b ? names.has(a) : names.has(a) !== names.has(b)) && !isDurand(a, b)),
      edgesOf: (names) => lines((a, b) => (names.has(a) || names.has(b)) && !isDurand(a, b)),
    };
  });
  world.catch(() => (world = null)); // try again the next time the Earth opens
  return world;
}

async function getJson<T>(url: string): Promise<T> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${url} ${res.status}`);
  return (await res.json()) as T;
}

const files = new Map<string, Promise<unknown>>();
function once<T>(url: string): Promise<T> {
  let file = files.get(url) as Promise<T> | undefined;
  if (!file) {
    file = getJson<T>(url);
    file.catch(() => files.delete(url));
    files.set(url, file);
  }
  return file;
}

export const loadRivers = () => once<River[]>("/data/rivers.json").catch(() => [] as River[]);
export const loadProvinces = () => once<Province[]>("/data/provinces.json");
export const loadEmpire = (id: string) => once<EmpireMaps>(`/data/history/${id}.json`);

/** Visual centre of a country: centroid of its largest ring. */
export function countryCentre(rings: Ring[]): { lat: number; lon: number } {
  let best: Position[] = [];
  let bestArea = -1;
  for (const { points } of rings) {
    let area = 0;
    for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
      area += points[j][0] * points[i][1] - points[i][0] * points[j][1];
    }
    if (Math.abs(area) > bestArea) {
      bestArea = Math.abs(area);
      best = points;
    }
  }
  let a = 0;
  let cx = 0;
  let cy = 0;
  for (let i = 0, j = best.length - 1; i < best.length; j = i++) {
    const f = best[j][0] * best[i][1] - best[i][0] * best[j][1];
    a += f;
    cx += (best[j][0] + best[i][0]) * f;
    cy += (best[j][1] + best[i][1]) * f;
  }
  if (Math.abs(a) < 1e-9) return { lon: best[0]?.[0] ?? 0, lat: best[0]?.[1] ?? 0 };
  let lon = cx / (3 * a);
  if (lon > 180) lon -= 360;
  if (lon < -180) lon += 360;
  return { lon, lat: cy / (3 * a) };
}

/** A closed curve through the given places ([lat, lon]), with round corners. */
export function smoothRing(points: readonly [number, number][]): Ring {
  const n = points.length;
  const at = (i: number) => points[(i + n) % n];
  const out: Position[] = [];
  for (let i = 0; i < n; i++) {
    const [p0, p1, p2, p3] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
    for (let k = 0; k < 10; k++) {
      const t = k / 10;
      const mix = (a: number, b: number, c: number, d: number) =>
        0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t);
      out.push([mix(p0[1], p1[1], p2[1], p3[1]), mix(p0[0], p1[0], p2[0], p3[0])]);
    }
  }
  return makeRing(unwrap(out));
}
