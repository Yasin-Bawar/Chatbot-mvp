import { describe, expect, it } from "vitest";
import { SIM_GUIDE, simFields } from "@/lib/prompts/sim-guide";
import { lessonTerms } from "@/lib/voice/terms";
import { applyChange } from "@/lib/visuals/change";
import { EXPLORE_ALIASES, SIM_GROUPS, type SimGroup } from "@/lib/visuals/explore";
import { evaporation, fallsAs, inside, photosynthesis, quakeEffect, quakeEnergy, quakeIntensity, volcano, warning, zoneAt } from "@/lib/visuals/nature";
import { parseVisual } from "@/lib/visuals/parse";
import { PARTS, resolveParts } from "@/lib/visuals/parts";
import { SIM_PARAMS, SIM_TITLES } from "@/lib/visuals/physics";
import { combine, formulaTex, graphFn, simplest, slopeAt, solid } from "@/lib/visuals/shapes";
import { dayLength, dayPart, eclipse, moonPhase, noonSun, seasonOf, solarDate } from "@/lib/visuals/space";
import type { SimSpec, SimType } from "@/lib/visuals/types";

const sim = (data: unknown) => parseVisual("sim", JSON.stringify(data)) as (SimSpec & { kind: "sim" }) | null;
const TYPES = Object.values(SIM_GROUPS).flat();

describe("space", () => {
  it("counts days from the first of Hamal", () => {
    expect([1, 94, 187, 277].map((d) => solarDate(d))).toEqual(["حمل", "سرطان", "میزان", "جدی"].map((month) => ({ day: 1, month })));
    expect(new Set([10, 100, 200, 300].map(seasonOf)).size).toBe(4);
  });

  it("gives Kabul its long summer and short winter days", () => {
    expect(dayLength(1, 23.5)).toBeCloseTo(12, 0);
    expect(dayLength(94, 23.5)).toBeGreaterThan(14);
    expect(dayLength(277, 23.5)).toBeLessThan(10.2);
    // Without the tilt there are no seasons.
    expect(dayLength(94, 0)).toBeCloseTo(dayLength(277, 0), 5);
    expect(noonSun(94, 23.5)).toBeCloseTo(79, 0);
    expect([dayPart(12).id, dayPart(0).id]).toEqual(["day", "night"]);
  });

  it("knows the phases of the moon and eclipses", () => {
    expect([0, 7.5, 15, 22].map((d) => moonPhase(d).fa)).toEqual(["مهتاب نو", "ربع اول", "مهتاب پُر (بدر)", "ربع آخر"]);
    expect(moonPhase(15).lit).toBeGreaterThan(0.98);
    for (const lunar of [true, false]) {
      expect(eclipse(lunar, 0).part).toBeCloseTo(1, 1);
      expect(eclipse(lunar, 5).part).toBe(0);
    }
  });
});

describe("math", () => {
  it("volume and surface of the solids", () => {
    expect(solid("cube", { a: 4 })).toMatchObject({ volume: 64, surface: 96 });
    expect(solid("box", { a: 6, b: 3, c: 4 })).toMatchObject({ volume: 72, surface: 108 });
    const [cylinder, cone] = (["cylinder", "cone"] as const).map((t) => solid(t, { r: 3, h: 4 }));
    expect(cone.volume).toBeCloseTo(cylinder.volume / 3);
    expect(cone.slant).toBeCloseTo(5);
    expect(solid("sphere", { r: 3 }).volume).toBeCloseTo((2 / 3) * solid("cylinder", { r: 3, h: 6 }).volume);
  });

  it("adds and takes away fractions with a common denominator", () => {
    expect(combine([1, 2], [1, 3], false)).toMatchObject({ pieces: 6, x: 3, y: 2, result: [5, 6] });
    expect(combine([1, 2], [1, 3], true).result).toEqual([1, 6]);
    expect(simplest([6, 8])).toEqual([3, 4]);
  });

  it("reads formulas with letters, and never runs code", () => {
    const f = graphFn("a*x^2 + b*x + c")!;
    expect(f.letters).toEqual(["a", "b", "c"]);
    expect(f.at(2, { a: 1, b: -2, c: -3 })).toBe(-3);
    expect(slopeAt((x) => x * x, 3)).toBeCloseTo(6, 3);
    for (const bad of ["alert(1)", "x;y", "process.exit()", "constructor", ""]) expect(graphFn(bad)).toBeNull();
    expect(formulaTex("a*x^2 + c")).toContain("x^");
  });
});

describe("nature", () => {
  it("the smallest need sets the speed of photosynthesis", () => {
    expect(photosynthesis(0, 80, 80).rate).toBe(0);
    expect(photosynthesis(80, 80, 10).limit).toBe("water");
    expect(photosynthesis(90, 90, 90).limit).toBeNull();
  });

  it("earthquakes: size, depth and waves", () => {
    expect(quakeEnergy(7)).toBeCloseTo(1000);
    expect(quakeIntensity(6, 10)).toBeGreaterThan(quakeIntensity(6, 200));
    expect(quakeEffect(quakeIntensity(7, 10)).level).toBe(3);
    expect(warning(10, 100)).toBeGreaterThan(warning(10, 20));
  });

  it("the inside of the Earth, climate, rain and volcanoes", () => {
    expect([10, 1000, 4000, 6000].map((d) => inside(d).id)).toEqual(["crust", "mantle", "outer_core", "inner_core"]);
    expect([0, 34, -40, 80, -90].map((l) => zoneAt(l).id)).toEqual(["tropical", "temperate_north", "temperate_south", "polar_north", "polar_south"]);
    expect([fallsAs(-5), fallsAs(20)]).toEqual(["برف", "باران"]);
    expect(evaporation(35)).toBeGreaterThan(evaporation(5));
    expect([volcano(30, false).erupts, volcano(70, false).erupts]).toEqual([false, true]);
  });
});

describe("the new experiments", () => {
  it("every type opens, with sliders that start inside their range", () => {
    for (const type of TYPES) {
      expect(sim({ type }), type).toMatchObject({ type });
      expect(SIM_TITLES[type]).toBeTruthy();
      for (const d of SIM_PARAMS[type]) {
        expect(d.value >= d.min && d.value <= d.max, `${type} ${d.key}`).toBe(true);
        if (d.options) expect(d.options).toHaveLength(d.max - d.min + 1);
      }
    }
    for (const [name, type] of Object.entries(EXPLORE_ALIASES)) expect(sim({ type: name }), name).toMatchObject({ type });
    expect(sim({ type: "plant cell" })!.params.plant).toBe(1);
    expect(sim({ type: "lunar eclipse" })!.params.lunar).toBe(1);
    expect(sim({ type: "graph", fn: "stop it" })!.fn).toBe("x^2");
  });

  it("the teacher can point at parts by name, in Dari or English", () => {
    expect(resolveParts("cell", ["Nucleus", "مایتوکاندریا", "cell wall", "arm"])).toEqual(["nucleus", "mitochondria", "wall"]);
    for (const [type, parts] of Object.entries(PARTS)) {
      expect(new Set(parts.map((p) => p.id)).size, type).toBe(parts.length);
      expect(resolveParts(type as SimType, parts.map((p) => p.fa))).toEqual(parts.map((p) => p.id));
    }
    const cell = parseVisual("sim", '{"type":"cell"}')!;
    const pointed = applyChange(cell, { point: ["nucleus"] }) as SimSpec & { kind: "sim" };
    expect(pointed.point).toEqual(["nucleus"]);
    // It stays when something else changes, and ends with an empty list.
    expect(applyChange(pointed as never, { params: { plant: 1 } })).toMatchObject({ point: ["nucleus"], params: { plant: 1 } });
    expect((applyChange(pointed as never, { point: [] }) as SimSpec).point ?? []).toEqual([]);
  });

  it("the AI's instructions name every type, slider and part, and nothing else", () => {
    for (const group of Object.keys(SIM_GROUPS) as SimGroup[]) {
      const text = SIM_GUIDE[group];
      for (const type of SIM_GROUPS[group]) {
        expect(text, type).toContain(`"${type}"`);
        for (const d of SIM_PARAMS[type]) if (d.key !== "z" && d.key !== "speed") expect(text, `${type} ${d.key}`).toMatch(new RegExp(`\\b${d.key}\\b`));
        for (const p of PARTS[type] ?? []) expect(text, `${type} ${p.id}`).toMatch(new RegExp(`\\b${p.id}\\b`));
      }
      for (const [, name] of text.matchAll(/"([a-z]+)" /g)) if (!["fn", "element", "equation", "substance"].includes(name)) expect(SIM_GROUPS[group]).toContain(name);
    }
  });

  it("the teacher says the names that are on the picture", () => {
    expect(simFields(["life"])).toContain("nucleus هسته");
    expect(simFields(["earth"])).toContain("mantle مانتل");
    expect(simFields(["physics"])).not.toContain("هسته");
    expect(simFields(["math"])).toContain("unfold باز کردن");
    expect(simFields(["life"])).toContain("plant حجره حیوانی/حجره نباتی");
  });

  it("the listener expects the names on the picture", () => {
    const terms = lessonTerms("biology", "حجره", parseVisual("sim", '{"type":"cell"}'));
    expect(terms).toContain("مایتوکاندریا");
    expect(terms).toContain("جهاز گلجی");
    expect(terms.length).toBeLessThanOrEqual(50);
  });
});

describe("what the live AI really wrote", () => {
  it("reads formulas in every usual form", () => {
    const at2 = (fn: string) => graphFn(fn)?.at(2, { a: 1, b: 1, c: 1, d: 1, m: 3, k: 4, n: 2 });
    expect(at2("f(x) = x²+1")).toBe(5);
    expect(at2("mx + b")).toBe(7);
    expect(at2("x^2 + k")).toBe(8);
    expect(at2("|x - 5|")).toBe(3);
    expect(at2("\\frac{1}{x}")).toBe(0.5);
    expect(at2("\\sqrt{x+7}")).toBe(3);
    expect(at2("۲x + ۱")).toBe(5);
    expect(formulaTex("\\frac{1}{x}")).toBe("\\frac{1}{x}");
  });

  it("finds the formula inside params, and the change then moves the graph", () => {
    const graph = parseVisual("sim", '{"type": "graph", "params": {"fn": "x^2 + d", "d": 0}}') as SimSpec;
    expect(graph.fn).toBe("x^2 + d");
    expect((applyChange(graph, '{"params": {"d": -3}}') as SimSpec).params.d).toBe(-3);
    expect((applyChange(graph, '{"params": {"fn": "x^3"}}') as SimSpec).fn).toBe("x^3");
  });

  it("also takes words, parts and play from params", () => {
    expect(parseVisual("sim", '{"type": "atom", "params": {"element": "Na"}}')).toMatchObject({ params: { z: 11 } });
    expect(parseVisual("sim", '{"type": "cell", "params": {"plant": true, "point": ["nucleus"], "play": true}}')).toMatchObject({ params: { plant: 1 }, point: ["nucleus"], cue: { play: true } });
  });

  it("drops a title that is no longer true", () => {
    const plant = parseVisual("sim", '{"type": "cell", "title": "حجره نباتی", "params": {"plant": 1}}')!;
    expect(applyChange(plant, '{"params": {"plant": 0}}')!.title).toBe(SIM_TITLES.cell);
    expect(applyChange(plant, '{"point": ["nucleus"]}')!.title).toBe("حجره نباتی");
    const ball = parseVisual("sim", '{"type": "projectile", "title": "پرتاب توپ با زاویه ۳۰ درجه", "params": {"angle": 30}}')!;
    expect(applyChange(ball, '{"params": {"angle": 60}}')!.title).toBe(SIM_TITLES.projectile);
    expect(applyChange(plant, '{"params": {"plant": 0}, "title": "حجره حیوانی"}')!.title).toBe("حجره حیوانی");
  });
});
