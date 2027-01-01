import type { BodySystem } from "./anatomy";

/**
 * Interactive visuals the teacher can put in an answer, each as one JSON object in a
 * fenced block: ```globe, ```molecule, ```sim or ```anatomy. They open full screen.
 */

export type LatLon = { lat: number; lon: number };

/** Orders the teacher gives a visual once, at the moment it is shown or changed. */
export interface Cue {
  /** Run or stop the years of a map or an experiment. */
  play?: boolean;
  /** Start the experiment again. */
  restart?: boolean;
  /** Turn the model, or hold it still. */
  spin?: boolean;
  /** The body breathes and its heart beats. */
  alive?: boolean;
  /** The teacher asked a question: what the student does next on the visual is the answer. */
  ask?: boolean;
}

export interface GlobeSpec {
  kind: "globe";
  title: string;
  note?: string;
  /** Where the camera looks first. */
  focus: LatLon | null;
  /** 1 = whole Earth … 4 = close (a region). */
  zoom: number;
  /** Countries to colour (English names from world-atlas, aliases and Dari names accepted). */
  highlight: { name: string; label?: string; color?: string }[];
  /** Pins. One with a year stays hidden until the map reaches that year. */
  markers: { lat: number; lon: number; label: string; color?: string; year?: number }[];
  routes: { points: [number, number][]; label?: string; color?: string }[];
  /** "satellite" (real photo of the Earth, default) or "map" (clean political map). */
  view: "satellite" | "map";
  /** Show river names (rivers are always drawn). */
  rivers: boolean;
  /** Name every country with its flag ("countries" mode). */
  countries: boolean;
  /** Old states drawn with their real borders (ids of lib/visuals/history.ts). `year` pins one to its own year. */
  empires: { id: string; label?: string; color?: string; year?: number }[];
  /** The year of the map (negative = before Christ); null when it shows only today. */
  year: number | null;
  /** The teacher's own areas, made of today's countries, of Afghan provinces, or drawn through points. */
  areas: MapArea[];
  /** Movements: armies, trade, migration. */
  arrows: { points: [number, number][]; label?: string; color?: string }[];
  /** Name the 34 provinces of Afghanistan. */
  provinces: boolean;
  /** How strongly today's borders show. */
  borders: "today" | "faded" | "none";
}

export interface MapArea {
  label: string;
  color?: string;
  /** Names as in `highlight`. */
  countries: string[];
  /** English names of Afghan provinces, e.g. "Kandahar". */
  provinces: string[];
  /** [lat, lon] around the area; the map rounds the corners and keeps it on land. */
  points: [number, number][];
  /** The area may cover the sea too. */
  water: boolean;
}

export interface MoleculeAtom {
  el: string;
  /** Formal charge, e.g. -1 for O⁻ (affects lone pairs). */
  charge?: number;
}

export interface MoleculeSpec {
  kind: "molecule";
  title: string;
  note?: string;
  /** A built-in molecule (see lib/visuals/molecules.ts), e.g. "water". */
  preset?: string;
  formula?: string;
  atoms: MoleculeAtom[];
  /** [atomIndexA, atomIndexB, bondOrder?] — indices are 0-based. */
  bonds: [number, number, number][];
  /** Elements to point out, e.g. ["O"]; the others fade. */
  point: string[];
}

export type SimType =
  | "projectile"
  | "pendulum"
  | "incline"
  | "circuit"
  | "wave"
  | "states"
  | "freefall"
  | "spring"
  | "collision"
  | "lens"
  | "refraction"
  | "atom"
  | "reaction"
  | "ph"
  | "gas"
  // Space, math, life and Earth (lib/visuals/explore.ts).
  | "solar"
  | "daynight"
  | "seasons"
  | "moon"
  | "eclipse"
  | "cube"
  | "box"
  | "cylinder"
  | "cone"
  | "pyramid"
  | "sphere"
  | "graph"
  | "fraction"
  | "circle"
  | "pythagoras"
  | "trig"
  | "cell"
  | "photosynthesis"
  | "flower"
  | "watercycle"
  | "volcano"
  | "earthquake"
  | "layers"
  | "climate";

export interface SimSpec {
  kind: "sim";
  type: SimType;
  title: string;
  note?: string;
  /** Starting values for the sliders (units as in SIM_PARAMS). */
  params: Record<string, number>;
  /** For "states": the substance and its melting / boiling points in °C. */
  substance?: { name: string; melt: number; boil: number };
  /** For "reaction": a balanced equation such as "2H2 + O2 -> 2H2O". */
  equation?: string;
  /** For "graph": the formula, e.g. "a*x^2 + b*x + c". */
  fn?: string;
  /** Parts to point out (lib/visuals/parts.ts), e.g. ["nucleus"]. */
  point?: string[];
}

export interface AnatomySpec {
  kind: "anatomy";
  title: string;
  note?: string;
  /** Which body system to show (lib/visuals/anatomy.ts); null = the whole body. */
  system: BodySystem | null;
  /** Organ keys to point out with labels. */
  highlight: string[];
}

export type VisualSpec = (GlobeSpec | MoleculeSpec | SimSpec | AnatomySpec) & { cue?: Cue };
export type VisualKind = VisualSpec["kind"];

export const VISUAL_LANGS: readonly VisualKind[] = ["globe", "molecule", "sim", "anatomy"];
