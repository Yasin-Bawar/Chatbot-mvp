import { EMPIRES } from "@/lib/visuals/history";
import { PROVINCES } from "@/lib/visuals/provinces";

/**
 * What the AI must know to draw maps, shared by the chat and the voice teachers.
 * Built once from the data, so it is always the same text (the prompt cache needs that).
 */
const years = (from: number, to: number) => {
  const one = (y: number) => (y < 0 ? `${-y}BC` : `${y}`);
  return `${one(from)}-${one(to)}`;
};

export const MAP_GUIDE = `Fields of a globe (all optional except "title"):
- "empires": old states with their REAL borders, already in the app: ["durrani"]. One "year" for the whole map: {"empires": ["durrani"], "year": 1772}; negative years are before Christ (-323). The app draws the border of that year, the name, the capital, a legend and a year slider, and moves the camera so it fits: leave out "focus" and "zoom". Several empires with one year appear and disappear as the slider moves. To compare different times, give each its own year: [{"id": "ghaznavid", "year": 1030}, {"id": "durrani", "year": 1762}].
  Ids and years: ${EMPIRES.map((e) => `${e.id} ${years(...e.years)}${e.peak !== e.years[1] ? ` (largest about ${e.peak < 0 ? `${-e.peak}BC` : e.peak})` : ""}`).join(", ")}.
- RULE: for an old empire, kingdom or dynasty ALWAYS use "empires". NEVER show one by highlighting today's countries. Take its years and capital from this list and what you see on the map, not from memory. If a state is not in the list, draw it with "areas" and say that the map is approximate.
- "areas": your own coloured areas with a name: {"label": "زون شمال", "color": "#d97706", "provinces": ["Balkh", "Jawzjan"]} or {"label": "...", "countries": ["Iran", "Iraq"]} or {"label": "...", "points": [[lat, lon], ...]} (8 to 25 points around the area, in order; the app rounds the corners and keeps it on land; "water": true for a sea or a climate belt).
- "provinces": true shows and names the 34 provinces of Afghanistan. Names for "areas": ${Object.keys(PROVINCES).join(", ")}.
- "arrows": movements such as armies, trade or migration: {"points": [[lat, lon], ...], "label": "...", "color": "#dc2626"} (3 to 12 real places on the way). "routes": a road that both sides use, such as the Silk Road (same shape).
- "markers": {"lat": 34.53, "lon": 69.17, "label": "کابل"}; add "year" to a battle or an event, and it appears when the map reaches that year.
- "highlight": today's countries, by English name. "rivers": true names the rivers. "countries": true names every country with its flag.
- "focus": {"lat", "lon"} and "zoom" 1 (whole Earth) to 5 (a few provinces). "view": "satellite" (photo) or "map" (clean political map). "borders": today's borders "today", "faded" or "none".
- The line between Afghanistan and Pakistan is drawn dashed with its name, «خط دیورند». Use that name and stay neutral about it.`;
