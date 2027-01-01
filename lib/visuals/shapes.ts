/**
 * Numbers behind the math visuals: solids, circles, triangles, fractions and
 * graphs. Pure functions, tested in tests/explore.test.ts.
 */
import { compileExpr, plainFormula, type Letters } from "@/lib/board/expr";

export type SolidType = "cube" | "box" | "cylinder" | "cone" | "pyramid" | "sphere";
export const SOLIDS: readonly SolidType[] = ["cube", "box", "cylinder", "cone", "pyramid", "sphere"];

export interface SolidSize {
  volume: number;
  surface: number;
  /** The slanted height of a cone or a pyramid. */
  slant?: number;
  /** LaTeX, for the formula on the picture. */
  formulas: [string, string];
}

export function solid(type: SolidType, p: Record<string, number>): SolidSize {
  const { a = 1, b = 1, c = 1, r = 1, h = 1 } = p;
  switch (type) {
    case "cube":
      return { volume: a ** 3, surface: 6 * a * a, formulas: ["V = a^3", "S = 6a^2"] };
    case "box":
      return { volume: a * b * c, surface: 2 * (a * b + b * c + a * c), formulas: ["V = abc", "S = 2(ab + bc + ac)"] };
    case "cylinder":
      return { volume: Math.PI * r * r * h, surface: 2 * Math.PI * r * (r + h), formulas: ["V = \\pi r^2 h", "S = 2\\pi r^2 + 2\\pi r h"] };
    case "cone": {
      const slant = Math.hypot(r, h);
      return { volume: (Math.PI * r * r * h) / 3, surface: Math.PI * r * (r + slant), slant, formulas: ["V = \\tfrac{1}{3}\\pi r^2 h", "S = \\pi r^2 + \\pi r l"] };
    }
    case "pyramid": {
      const slant = Math.hypot(a / 2, h);
      return { volume: (a * a * h) / 3, surface: a * a + 2 * a * slant, slant, formulas: ["V = \\tfrac{1}{3}a^2 h", "S = a^2 + 2al"] };
    }
    case "sphere":
      return { volume: (4 / 3) * Math.PI * r ** 3, surface: 4 * Math.PI * r * r, formulas: ["V = \\tfrac{4}{3}\\pi r^3", "S = 4\\pi r^2"] };
  }
}

/* ---------- fractions ---------- */

export function gcd(a: number, b: number): number {
  let [x, y] = [Math.abs(Math.round(a)), Math.abs(Math.round(b))];
  while (y) [x, y] = [y, x % y];
  return x || 1;
}
export const lcm = (a: number, b: number) => Math.abs(a * b) / gcd(a, b);

export type Fraction = [number, number];
export const simplest = ([n, d]: Fraction): Fraction => [n / gcd(n, d), d / gcd(n, d)];

/** Both fractions in equal pieces, and their sum or difference in those pieces. */
export function combine(x: Fraction, y: Fraction, minus: boolean): { pieces: number; x: number; y: number; result: Fraction } {
  const pieces = lcm(x[1], y[1]);
  const nx = (x[0] * pieces) / x[1];
  const ny = (y[0] * pieces) / y[1];
  return { pieces, x: nx, y: ny, result: [minus ? nx - ny : nx + ny, pieces] };
}

/* ---------- graphs ---------- */

/** Letters a formula may use besides x; each one becomes a slider. */
export const GRAPH_LETTERS = ["a", "b", "c", "d", "m", "k", "n"] as const;

export interface GraphFn {
  letters: string[];
  at: (x: number, v: Letters) => number;
}

/** Reads a formula such as «a*x^2 + b*x + c» (never with eval). */
export function graphFn(source: string): GraphFn | null {
  const f = compileExpr(source, GRAPH_LETTERS);
  if (!f) return null;
  // A letter counts when changing it changes the answer somewhere.
  const ones: Letters = Object.fromEntries(GRAPH_LETTERS.map((l) => [l, 1]));
  const spots = [-2.3, -1, -0.4, 0.7, 1.9, 3.1];
  const letters = GRAPH_LETTERS.filter((l) => spots.some((x) => !same(f(x, ones), f(x, { ...ones, [l]: 2.5 }))));
  return { letters, at: f };
}
const same = (a: number, b: number) => Object.is(a, b) || Math.abs(a - b) < 1e-9;

export function slopeAt(f: (x: number) => number, x: number): number {
  const d = 1e-4;
  return (f(x + d) - f(x - d)) / (2 * d);
}

/** The formula as LaTeX, for the picture: a*x^2 → ax^2, sqrt(x) → \sqrt{x}. */
export function formulaTex(source: string): string {
  return plainFormula(source)
    .replace(/\(\(([^()]*)\)\/\(([^()]*)\)\)/g, "\\frac{$1}{$2}")
    .replace(/\*\*/g, "^")
    .replace(/\^\(([^()]*)\)/g, "^{$1}")
    .replace(/\^(-?\d+\.?\d*)/g, "^{$1}")
    .replace(/sqrt\(([^()]*)\)/g, "\\sqrt{$1}")
    .replace(/(\d)\s*\*\s*(\d)/g, "$1 \\cdot $2")
    .replace(/\s*\*\s*/g, "")
    .replace(/(?<!\\)\b(sin|cos|tan|ln|log|exp)(?=[\s(x\d])/g, "\\$1 ")
    .replace(/abs\(([^()]*)\)/g, "|$1|")
    .replace(/(?<!\\)\bpi\b|π/g, "\\pi ");
}
