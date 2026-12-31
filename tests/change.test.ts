import { beforeEach, describe, expect, it } from "vitest";
import { CHANGES, stepsRules } from "@/lib/prompts/change-guide";
import { clearActs, noteAct, noteScreen, onAct, takeActs } from "@/lib/visuals/acts";
import { applyChange, parseShow } from "@/lib/visuals/change";
import { GALLERY } from "@/lib/visuals/gallery";
import { parseVisual } from "@/lib/visuals/parse";
import type { AnatomySpec, GlobeSpec, MoleculeSpec, SimSpec, VisualKind, VisualSpec } from "@/lib/visuals/types";

const make = (kind: VisualKind, data: unknown) => parseVisual(kind, JSON.stringify(data))!;
const map = make("globe", { title: "درانی", empires: ["durrani"], year: 1762, markers: [{ lat: 31.6, lon: 65.7, label: "کندهار" }] });

describe("changing a map", () => {
  const change = (c: unknown, from: VisualSpec = map) => applyChange(from, c) as (GlobeSpec & VisualSpec) | null;

  it("changes only what is written", () => {
    const next = change('{"year": 1793}')!;
    expect(next).toEqual({ ...map, year: 1793 });
    expect(change({ year: 1762 })).toBeNull();
    expect(change("not json")).toBeNull();
    expect(change({ nonsense: true })).toBeNull();
  });

  it("adds, replaces and removes things by name", () => {
    const more = change({ add: { markers: [{ lat: 29.4, lon: 77, label: "پانی‌پت" }], arrows: [{ points: [[31, 65], [34, 69]], label: "لشکر" }], empires: ["mughal"] } })!;
    expect(more.markers.map((m) => m.label)).toEqual(["کندهار", "پانی‌پت"]);
    expect(more.empires.map((e) => e.id)).toEqual(["durrani", "mughal"]);
    const again = change({ add: { markers: { lat: 30, lon: 77, label: "پانی‌پت" } } }, more)!;
    expect(again.markers.map((m) => m.lat)).toEqual([31.6, 30]);
    const less = change({ remove: ["لشکر", "Mughal Empire"] }, again)!;
    expect([less.arrows.length, less.empires.length, less.markers.length]).toEqual([0, 1, 2]);
    expect(change({ remove: "markers" }, less)!.markers).toEqual([]);
  });

  it("moves the camera to the new things, unless told where to look", () => {
    const near = change({ focus: { lat: 34.5, lon: 69 }, zoom: 4 })!;
    expect(near).toMatchObject({ focus: { lat: 34.5, lon: 69 }, zoom: 4 });
    expect(change({ year: 1800 }, near)!.focus).toEqual({ lat: 34.5, lon: 69 });
    expect(change({ add: { empires: ["mughal"] } }, near)!.focus).toBeNull();
  });

  it("fades today's borders when an empire comes in, and moves empires that had their own year", () => {
    const today = make("globe", { title: "x", highlight: ["Afghanistan"] }) as GlobeSpec;
    expect([today.borders, change({ add: { empires: ["durrani"] } }, today)!.borders]).toEqual(["today", "faded"]);
    const two = make("globe", { title: "x", empires: [{ id: "ghaznavid", year: 1030 }, { id: "durrani", year: 1762 }] });
    const moved = change({ year: 1000 }, two)!;
    expect(moved.year).toBe(1000);
    expect(moved.empires.every((e) => e.year === undefined)).toBe(true);
  });

  it("gives an order (play, ask) only once", () => {
    const asked = change({ ask: true, play: true })!;
    expect(asked.cue).toEqual({ ask: true, play: true });
    expect(change({ year: 1800 }, asked)!.cue).toBeUndefined();
  });
});

describe("changing the other visuals", () => {
  it("experiments: moves sliders, keeps the others", () => {
    const sim = make("sim", { type: "projectile", params: { v0: 20, angle: 45 } });
    expect((applyChange(sim, { params: { angle: 60 } }) as SimSpec).params).toEqual({ v0: 20, angle: 60 });
    expect((applyChange(sim, { angle: 30, restart: true }) as VisualSpec).cue).toEqual({ restart: true });
    expect((applyChange(sim, { type: "pendulum", params: { length: 2 } }) as SimSpec)).toMatchObject({ type: "pendulum", params: { length: 2 } });
    const atom = make("sim", { type: "atom", element: "Na" });
    expect((applyChange(atom, { element: "O" }) as SimSpec).params.z).toBe(8);
    const reaction = make("sim", { type: "reaction", equation: "2H2 + O2 -> 2H2O" });
    expect((applyChange(reaction, { equation: "N2 + 3H2 -> 2NH3" }) as SimSpec).equation).toBe("N2 + 3H2 -> 2NH3");
  });

  it("molecules and the body", () => {
    const water = make("molecule", { preset: "water", title: "آب" });
    expect(applyChange(water, { point: ["o"] })).toMatchObject({ preset: "water", title: "آب", point: ["O"] });
    expect(applyChange(water, { preset: "methane" })).toMatchObject({ preset: "methane", title: "", point: [] });
    const heart = make("anatomy", { title: "قلب", system: "circulatory", highlight: ["heart"] });
    expect(applyChange(heart, { system: "digestive" })).toMatchObject({ system: "digestive", highlight: [] });
    expect((applyChange(heart, { highlight: ["lungs"] }) as AnatomySpec)).toMatchObject({ system: "respiratory", highlight: ["lungs"] });
    expect(applyChange(heart, { alive: true })?.cue).toEqual({ alive: true });
  });

  it("every example in the AI's instructions changes something", () => {
    const start: Record<VisualKind, VisualSpec> = {
      globe: map,
      sim: make("sim", { type: "projectile", params: { v0: 20, angle: 45 } }),
      molecule: make("molecule", { preset: "water" }) as MoleculeSpec,
      anatomy: make("anatomy", { system: "circulatory" }),
    };
    for (const kind of Object.keys(CHANGES) as VisualKind[]) {
      const examples = CHANGES[kind].split(" · ").map((x) => x.slice(x.indexOf("{"), x.lastIndexOf("}") + 1));
      expect(examples.length).toBeGreaterThan(2);
      const full = kind === "globe" ? applyChange(map, { add: { arrows: [{ points: [[31, 65], [34, 69]], label: "راه" }] } })! : start[kind];
      let at = start[kind];
      for (const e of examples) {
        const next = applyChange(at, e) ?? applyChange(full, e);
        expect(next, `${kind} ${e}`).not.toBeNull();
        at = next!;
      }
    }
  });
});

describe("a visual with steps", () => {
  it("each step goes on from the one before", () => {
    const show = parseShow("globe", stepsRules(["globe"]).match(/```globe\n([\s\S]*?)\n```/)![1])!;
    expect(show.steps.map((s) => (s.spec as GlobeSpec).year)).toEqual([1747, 1761, 1793]);
    expect(show.steps.map((s) => (s.spec as GlobeSpec).markers.length)).toEqual([0, 1, 0]);
  });

  it("ignores steps without words, and one step alone", () => {
    expect(parseShow("globe", '{"title": "x", "steps": [{"year": 1}, {"text": "الف"}]}')!.steps).toEqual([]);
    expect(parseShow("molecule", '{"steps": []}')).toBeNull();
  });

  it("the stories of the gallery change at every step", () => {
    const stories = GALLERY.filter((g) => "steps" in g.data);
    expect(stories.length).toBeGreaterThan(0);
    for (const g of stories) {
      const { steps } = parseShow(g.kind, JSON.stringify(g.data))!;
      expect(steps.length, g.id).toBe((g.data.steps as unknown[]).length);
      for (let i = 1; i < steps.length; i++) expect(steps[i].spec, `${g.id} ${i}`).not.toEqual(steps[i - 1].spec);
    }
  });
});

describe("what the student does on a visual", () => {
  beforeEach(clearActs);

  it("tells the teacher once, with the last value of each control", () => {
    let calls = 0;
    const off = onAct(() => calls++);
    noteAct("angle", "set angle to 50");
    noteAct("place", "tapped Iran");
    noteAct("angle", "set angle to 60");
    noteScreen("projectile angle=60");
    off();
    noteScreen("projectile angle=60");
    expect(calls).toBe(3);
    expect(takeActs()).toBe("[visual: the student tapped Iran, then set angle to 60; now on screen: projectile angle=60]");
    expect(takeActs()).toBe("");
  });
});
