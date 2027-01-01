import { LUNAR_MONTH } from "./space";
import type { ParamDef } from "./physics";
import type { SimType } from "./types";

/** Which lessons an experiment belongs to. */
export type SimGroup = "physics" | "chemistry" | "math" | "space" | "life" | "earth";

export const SIM_GROUPS: Record<SimGroup, readonly SimType[]> = {
  physics: ["projectile", "freefall", "pendulum", "spring", "incline", "collision", "circuit", "wave", "lens", "refraction"],
  chemistry: ["atom", "reaction", "states", "ph", "gas"],
  math: ["cube", "box", "cylinder", "cone", "pyramid", "sphere", "graph", "fraction", "circle", "pythagoras", "trig"],
  space: ["solar", "daynight", "seasons", "moon", "eclipse"],
  life: ["cell", "photosynthesis", "flower"],
  earth: ["watercycle", "volcano", "earthquake", "layers", "climate"],
};
export const groupOf = (type: SimType) => (Object.keys(SIM_GROUPS) as SimGroup[]).find((g) => SIM_GROUPS[g].includes(type))!;

export type ExploreType = Exclude<SimType, "projectile" | "pendulum" | "incline" | "circuit" | "wave" | "states" | "freefall" | "spring" | "collision" | "lens" | "refraction" | "atom" | "reaction" | "ph" | "gas">;

const cm = (key: string, label: string, value: number, max = 10): ParamDef => ({ key, label, unit: "cm", min: 1, max, step: 0.5, value });
/** Opens the solid flat. Play does it by itself, there and back. */
const UNFOLD: ParamDef = { key: "unfold", label: "باز کردن", unit: "٪", min: 0, max: 100, step: 1, value: 0, run: { speed: 30, back: true, hold: true } };
const coefficient = (key: string, value: number): ParamDef => ({ key, label: key, unit: "", min: -5, max: 5, step: 0.1, value });

export const EXPLORE_PARAMS: Record<ExploreType, ParamDef[]> = {
  solar: [{ key: "speed", label: "سرعت", unit: "روز/s", min: 1, max: 200, step: 1, value: 20 }],
  daynight: [{ key: "hour", label: "ساعت کابل", unit: "", min: 0, max: 24, step: 0.25, value: 9, run: { speed: 1.5 } }],
  seasons: [
    { key: "day", label: "روز سال", unit: "", min: 1, max: 365, step: 1, value: 1, run: { speed: 16 } },
    { key: "tilt", label: "کجی محور", unit: "°", min: 0, max: 45, step: 0.5, value: 23.5 },
  ],
  moon: [{ key: "day", label: "روز ماه", unit: "", min: 0, max: LUNAR_MONTH, step: 0.5, value: 4, run: { speed: 2 } }],
  eclipse: [
    { key: "lunar", label: "نوع", unit: "", min: 0, max: 1, step: 1, value: 0, options: ["کسوف", "خسوف"] },
    { key: "pos", label: "جای مهتاب", unit: "", min: -5, max: 5, step: 0.05, value: -3, run: { speed: 0.9 } },
  ],
  cube: [cm("a", "ضلع a", 4), UNFOLD],
  box: [cm("a", "طول a", 6), cm("b", "عرض b", 3), cm("c", "ارتفاع c", 4), UNFOLD],
  cylinder: [cm("r", "شعاع r", 3, 6), cm("h", "ارتفاع h", 7), UNFOLD],
  cone: [cm("r", "شعاع r", 3, 6), cm("h", "ارتفاع h", 6), UNFOLD],
  pyramid: [cm("a", "قاعده a", 5), cm("h", "ارتفاع h", 5), UNFOLD],
  sphere: [
    cm("r", "شعاع r", 4, 6),
    { key: "box", label: "مقایسه", unit: "", min: 0, max: 1, step: 1, value: 0, options: ["کره", "داخل استوانه"] },
  ],
  graph: [
    { key: "x", label: "نقطه x", unit: "", min: -6, max: 6, step: 0.1, value: 1, run: { speed: 1.5, back: true, hold: true } },
    coefficient("a", 1),
    coefficient("b", 0),
    coefficient("c", 0),
    coefficient("d", 0),
    coefficient("m", 1),
    coefficient("k", 1),
    coefficient("n", 1),
  ],
  fraction: [
    { key: "op", label: "کار", unit: "", min: 0, max: 3, step: 1, value: 0, options: ["یک کسر", "مقایسه", "جمع", "تفریق"] },
    { key: "n1", label: "صورت ۱", unit: "", min: 0, max: 12, step: 1, value: 3 },
    { key: "d1", label: "مخرج ۱", unit: "", min: 1, max: 12, step: 1, value: 4 },
    { key: "n2", label: "صورت ۲", unit: "", min: 0, max: 12, step: 1, value: 1, when: (p) => p.op > 0 },
    { key: "d2", label: "مخرج ۲", unit: "", min: 1, max: 12, step: 1, value: 2, when: (p) => p.op > 0 },
  ],
  circle: [cm("r", "شعاع r", 3, 6), { key: "roll", label: "غلتاندن", unit: "٪", min: 0, max: 100, step: 1, value: 0, run: { speed: 25, back: true } }],
  pythagoras: [cm("a", "ضلع a", 3, 8), cm("b", "ضلع b", 4, 8)],
  trig: [{ key: "angle", label: "زاویه", unit: "°", min: 0, max: 360, step: 1, value: 30, run: { speed: 30 } }],
  cell: [{ key: "plant", label: "نوع", unit: "", min: 0, max: 1, step: 1, value: 0, options: ["حجره حیوانی", "حجره نباتی"] }],
  photosynthesis: [
    { key: "light", label: "نور", unit: "٪", min: 0, max: 100, step: 1, value: 80 },
    { key: "co2", label: "CO₂", unit: "٪", min: 0, max: 100, step: 1, value: 80 },
    { key: "water", label: "آب", unit: "٪", min: 0, max: 100, step: 1, value: 80 },
  ],
  flower: [{ key: "open", label: "باز شدن", unit: "٪", min: 0, max: 100, step: 1, value: 100 }],
  watercycle: [{ key: "heat", label: "گرمی هوا", unit: "°C", min: -10, max: 40, step: 1, value: 25 }],
  volcano: [
    { key: "pressure", label: "فشار", unit: "٪", min: 0, max: 100, step: 1, value: 75 },
    { key: "thick", label: "گدازه", unit: "", min: 0, max: 1, step: 1, value: 0, options: ["گدازه روان", "گدازه غلیظ"] },
  ],
  earthquake: [
    { key: "magnitude", label: "بزرگی", unit: "", min: 3, max: 9, step: 0.1, value: 6.3 },
    { key: "depth", label: "عمق", unit: "km", min: 5, max: 250, step: 5, value: 15 },
  ],
  layers: [{ key: "depth", label: "عمق", unit: "km", min: 0, max: 6370, step: 10, value: 0, run: { speed: 700, back: true, hold: true } }],
  climate: [{ key: "lat", label: "عرض‌البلد", unit: "°", min: -90, max: 90, step: 1, value: 34 }],
};

export const EXPLORE_TITLES: Record<ExploreType, string> = {
  solar: "نظام شمسی",
  daynight: "روز و شب",
  seasons: "چهار فصل",
  moon: "شکل‌های مهتاب",
  eclipse: "کسوف و خسوف",
  cube: "مکعب",
  box: "مکعب مستطیل",
  cylinder: "استوانه",
  cone: "مخروط",
  pyramid: "هرم",
  sphere: "کره",
  graph: "گراف تابع",
  fraction: "کسرها",
  circle: "دایره و عدد پی",
  pythagoras: "قضیه فیثاغورث",
  trig: "ساین و کوساین",
  cell: "حجره",
  photosynthesis: "ترکیب ضیایی",
  flower: "ساختمان گل",
  watercycle: "دوران آب",
  volcano: "آتشفشان",
  earthquake: "زلزله",
  layers: "طبقه‌های زمین",
  climate: "مناطق اقلیمی",
};

/** Other names the AI may use for the new types. */
export const EXPLORE_ALIASES: Record<string, ExploreType> = {
  solar_system: "solar",
  planets: "solar",
  planet: "solar",
  day_night: "daynight",
  day_and_night: "daynight",
  rotation: "daynight",
  season: "seasons",
  four_seasons: "seasons",
  moon_phases: "moon",
  phases_of_the_moon: "moon",
  lunar_phases: "moon",
  solar_eclipse: "eclipse",
  lunar_eclipse: "eclipse",
  eclipses: "eclipse",
  cuboid: "box",
  rectangular_prism: "box",
  prism: "box",
  square_pyramid: "pyramid",
  ball: "sphere",
  function: "graph",
  function_graph: "graph",
  plot: "graph",
  parabola: "graph",
  fractions: "fraction",
  pi: "circle",
  right_triangle: "pythagoras",
  pythagorean: "pythagoras",
  pythagorean_theorem: "pythagoras",
  unit_circle: "trig",
  trigonometry: "trig",
  sine: "trig",
  cells: "cell",
  animal_cell: "cell",
  plant_cell: "cell",
  photo_synthesis: "photosynthesis",
  plant: "photosynthesis",
  flowers: "flower",
  pollination: "flower",
  water_cycle: "watercycle",
  rain: "watercycle",
  volcanoes: "volcano",
  volcanic_eruption: "volcano",
  earthquakes: "earthquake",
  seismic: "earthquake",
  earth_layers: "layers",
  layers_of_the_earth: "layers",
  earth_structure: "layers",
  climate_zones: "climate",
  climates: "climate",
};
