/**
 * Numbers behind the Earth and plant visuals. Pure functions, tested in
 * tests/explore.test.ts. Simple school models, not scientific forecasts.
 */

/* ---------- photosynthesis ---------- */

/** Each need works up to the point where there is enough of it; the smallest one sets the speed. */
export function photosynthesis(light: number, co2: number, water: number): { rate: number; limit: "light" | "co2" | "water" | null } {
  const needs = [
    ["light", Math.min(1, light / 70)],
    ["co2", Math.min(1, co2 / 70)],
    ["water", Math.min(1, water / 50)],
  ] as const;
  const least = needs.reduce((a, b) => (b[1] < a[1] ? b : a));
  return { rate: least[1] * 100, limit: least[1] < 1 ? least[0] : null };
}
export const NEED_FA = { light: "نور", co2: "کاربن دای اکساید", water: "آب" } as const;

/* ---------- earthquake ---------- */

/** Energy compared with a magnitude 5 earthquake: each step of 1 is about 32 times more. */
export const quakeEnergy = (magnitude: number) => 10 ** (1.5 * (magnitude - 5));

/** How strongly the ground shakes right above it (1–12, the Shebalin formula). */
export function quakeIntensity(magnitude: number, depth: number): number {
  return Math.min(12, Math.max(1, 1.5 * magnitude - 3.5 * Math.log10(Math.max(1, depth)) + 3));
}
export function quakeEffect(intensity: number): { fa: string; level: 0 | 1 | 2 | 3 } {
  if (intensity < 4) return { fa: "کمی احساس می‌شود", level: 0 };
  if (intensity < 6) return { fa: "همه احساس می‌کنند", level: 1 };
  if (intensity < 8) return { fa: "خانه‌های ضعیف می‌شکند", level: 2 };
  return { fa: "ویرانگر", level: 3 };
}
/** Seconds between the fast P wave and the strong S wave, at a town this far away (km). */
export function warning(depth: number, away: number): number {
  const path = Math.hypot(depth, away);
  return path / 3.5 - path / 6;
}

/* ---------- layers of the Earth ---------- */

export const EARTH_RADIUS = 6371;
export const LAYERS = [
  { id: "crust", top: 0, bottom: 35, state: "جامد" },
  { id: "mantle", top: 35, bottom: 2890, state: "جامد نرم" },
  { id: "outer_core", top: 2890, bottom: 5150, state: "مایع" },
  { id: "inner_core", top: 5150, bottom: EARTH_RADIUS, state: "جامد" },
] as const;

/** About how hot it is (°C) at a depth in km. */
const HEAT: [number, number][] = [
  [0, 15],
  [35, 600],
  [200, 1350],
  [660, 1650],
  [2700, 2500],
  [2890, 3800],
  [5150, 5300],
  [EARTH_RADIUS, 5500],
];

export function inside(depth: number): { id: (typeof LAYERS)[number]["id"]; state: string; heat: number } {
  const d = Math.min(EARTH_RADIUS, Math.max(0, depth));
  const layer = LAYERS.find((l) => d < l.bottom) ?? LAYERS[3];
  const i = Math.max(1, HEAT.findIndex(([at]) => d <= at));
  const [d0, t0] = HEAT[i - 1];
  const [d1, t1] = HEAT[i];
  return { id: layer.id, state: layer.state, heat: t0 + ((t1 - t0) * (d - d0)) / (d1 - d0) };
}

/* ---------- climate zones ---------- */

export const ZONES = [
  { id: "polar_north", from: 66.5, to: 90, color: "#7dd3fc" },
  { id: "temperate_north", from: 23.5, to: 66.5, color: "#4ade80" },
  { id: "tropical", from: -23.5, to: 23.5, color: "#fb923c" },
  { id: "temperate_south", from: -66.5, to: -23.5, color: "#4ade80" },
  { id: "polar_south", from: -90, to: -66.5, color: "#7dd3fc" },
] as const;
export const zoneAt = (lat: number) => ZONES.find((z) => lat >= z.from) ?? ZONES[4];
/** About the mean temperature of the year at sea level, °C. */
export const meanHeat = (lat: number) => 27 - 47 * Math.sin((Math.abs(lat) * Math.PI) / 180) ** 2;

/* ---------- volcano ---------- */

export const ERUPTS_AT = 60;
export function volcano(pressure: number, thick: boolean): { erupts: boolean; fa: string } {
  if (pressure < ERUPTS_AT) return { erupts: false, fa: pressure < 30 ? "آرام" : "فشار بالا می‌رود" };
  return { erupts: true, fa: thick ? "انفجار با خاکستر" : "جاری شدن گدازه" };
}

/* ---------- water cycle ---------- */

/** Share of the strongest evaporation at this air temperature (°C). */
export const evaporation = (heat: number) => Math.min(1, Math.max(0.04, (heat + 5) / 45));
export const fallsAs = (heat: number) => (heat <= 1 ? "برف" : "باران");
