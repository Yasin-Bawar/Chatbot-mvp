import { SIM_GROUPS, type SimGroup } from "@/lib/visuals/explore";
import { PARTS } from "@/lib/visuals/parts";
import { SIM_PARAMS } from "@/lib/visuals/physics";

/**
 * What the AI must know about the live experiments (```sim / @show sim), by
 * subject. Each teacher gets only its own subjects; the chat gets all. Fixed
 * text, so the prompt cache keeps working.
 */
export const SIM_GUIDE: Record<SimGroup, string> = {
  physics: `Physics: "projectile" v0 (m/s), angle (°), h0 (m), g · "pendulum" length (m), amplitude (°), g · "incline" (friction, Newton's laws) mass (kg), angle (°), mu, g · "circuit" (Ohm's law) voltage (V), resistance (Ω) · "wave" amplitude (m), frequency (Hz), wavelength (m) · "freefall" (ball and feather) height (m), air (1 or 0), g · "spring" (Hooke's law) k (N/m), mass (kg), amplitude (m) · "collision" (momentum; cart 2 starts at rest) m1, m2 (kg), v1 (m/s), elastic (1 bounce, 0 stick) · "lens" focal, object (cm) · "refraction" (Snell's law, total reflection) angle (°), n1, n2`,
  chemistry: `Chemistry: "atom" (Bohr model, Z 1-20) with "element": "Na" · "reaction" (the atoms of a balanced equation rearrange) with "equation": "2H2 + O2 -> 2H2O" · "states" (solid, liquid, gas) temperature (°C), and "substance": {"name": "آب", "melt": 0, "boil": 100} · "ph" ph · "gas" (gas laws) temperature (°C), volume (L)`,
  math: `Math (lengths in cm, 1-10): "cube" a · "box" a, b, c · "cylinder" r, h (r up to 6) · "cone" r, h · "pyramid" (square base) a, h. These show V and S live, and unfold 0-100 opens them flat to show where the surface formula comes from; parts: base, side · "sphere" r, box (1 puts it in a cylinder: V is 2/3 of it) · "graph" with "fn": a formula in x that may use the letters a, b, c, d, m, k, n as sliders ("a*x^2 + b*x + c", "m*x + b", "a*sin(b*x)", "sqrt(x)", "abs(x)"); "fn" stands beside "params", not in it; x moves a point with its tangent · "fraction" op (0 one fraction, 1 compare, 2 add, 3 subtract), n1, d1, n2, d2 · "circle" (pi) r, roll 0-100 (the circle rolls once: the way is 2πr) · "pythagoras" a, b · "trig" (unit circle with sin and cos curves) angle 0-360`,
  space: `Space: "solar" (sizes and distances are not to scale) speed (days per second); point flies to a planet: mercury, venus, earth, mars, jupiter, saturn, uranus, neptune, sun · "daynight" (why it is day in Kabul and night in New York) hour 0-24 in Kabul · "seasons" day 1-365 (1 = ۱ حمل, 94 = ۱ سرطان, 187 = ۱ میزان, 277 = ۱ جدی), tilt (°; with 0 there are no seasons) · "moon" (phases) day 0-29.5 (0 new, 7.5 first quarter, 15 full, 22 last quarter) · "eclipse" lunar (0 کسوف, 1 خسوف), pos -5 to 5 (0 = the middle of the eclipse)`,
  life: `Cells and plants: "cell" plant (0 animal, 1 plant); parts: nucleus, membrane, cytoplasm, mitochondria, ribosome, er, golgi, lysosome and centriole (animal only), wall, chloroplast and vacuole (plant only) · "photosynthesis" light, co2, water (0-100 %; the smallest one sets the speed); parts: light, co2, water, leaf, oxygen, glucose · "flower" open 0-100 (0 = bud); parts: petal, sepal, stamen, anther, stigma, style, ovary, ovule; a bee carries the pollen when it is open`,
  earth: `Earth: "watercycle" heat (°C; below about 0 it snows); parts: evaporation, condensation, precipitation, runoff, groundwater · "volcano" pressure 0-100 (it erupts from 60), thick (0 runny lava that flows, 1 thick lava that explodes); parts: chamber, vent, crater, lava, ash, layers · "earthquake" magnitude 3-9, depth (km); parts: focus, epicenter, fault, waves · "layers" (inside the Earth) depth 0-6370 km; parts: crust, mantle, outer_core, inner_core · "climate" lat -90 to 90; parts: tropical, temperate_north, temperate_south, polar_north, polar_south`,
};

/** What the parts are called on the screen, so the student hears the word they read. */
function partNames(groups: readonly SimGroup[]): string {
  const parts = groups.flatMap((g) => SIM_GROUPS[g]).flatMap((type) => PARTS[type] ?? []);
  return [...new Set(parts.map((p) => `${p.id} ${p.fa}`))].join("، ");
}

/** What the sliders and buttons are called on the screen. */
function sliderNames(groups: readonly SimGroup[]): string {
  const sliders = groups.flatMap((g) => SIM_GROUPS[g]).flatMap((type) => SIM_PARAMS[type]);
  return [...new Set(sliders.filter((d) => d.label !== d.key).map((d) => `${d.key} ${d.options ? d.options.join("/") : d.label}`))].join("، ");
}

/** One line per subject that explains the fields all of them share. */
export const simFields = (groups: readonly SimGroup[]) => {
  const pointed = groups.some((g) => g !== "physics" && g !== "chemistry");
  const timed = groups.some((g) => g === "math" || g === "space" || g === "earth");
  return [
    ...(pointed ? [`"point": ["nucleus"] lights up 1-4 parts and shows a short explanation; use only the part names written here. In your sentences call a part by its name on the screen: ${partNames(groups)}.`] : []),
    ...(timed ? [`unfold, roll, x, angle, hour, day, pos and depth run by themselves with "play": true, and stand still at a value you set.`] : []),
    `"title" is the name of the thing, without its numbers: they change.`,
    `The student does not see the English keys. In sentences, "note" and "steps" use the name on the screen: ${sliderNames(groups)}.`,
  ].join(" ");
};

export const simGuide = (groups: readonly SimGroup[], bullet = "- ") => groups.map((g) => `${bullet}${SIM_GUIDE[g]}`).join("\n");
