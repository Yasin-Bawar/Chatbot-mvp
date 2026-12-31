import { existsSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { MAP_GUIDE } from "@/lib/prompts/map-guide";
import { pointInPolygons } from "@/lib/visuals/geo";
import { EMPIRES, frameFor, nameFor, resolveEmpire, seatFor, shamsiLabel, timelineOf, yearLabel, type HistoryFrame } from "@/lib/visuals/history";
import { parseVisual } from "@/lib/visuals/parse";
import { PROVINCES, resolveProvince } from "@/lib/visuals/provinces";
import type { GlobeSpec } from "@/lib/visuals/types";

const maps = (id: string) => JSON.parse(readFileSync(`public/data/history/${id}.json`, "utf8")) as { id: string; frames: HistoryFrame[] };
const ringsOf = (rings: number[][]) => rings.map((r) => Array.from({ length: r.length / 2 }, (_, i) => [r[2 * i] / 100, r[2 * i + 1] / 100]));
const covers = (rings: number[][], lat: number, lon: number) => pointInPolygons(lon, lat, [ringsOf(rings)]);
const globe = (data: unknown) => parseVisual("globe", JSON.stringify(data)) as GlobeSpec;

const HERAT = [34.34, 62.2] as const;
const KABUL = [34.53, 69.17] as const;
const KANDAHAR = [31.61, 65.71] as const;
const LAHORE = [31.55, 74.34] as const;
const PESHAWAR = [34.01, 71.58] as const;
const MULTAN = [30.2, 71.47] as const;
const MASHHAD = [36.3, 59.6] as const;
const DELHI = [28.65, 77.23] as const;
const ISFAHAN = [32.65, 51.67] as const;

describe("old empires", () => {
  it("every empire has its maps, in order, inside its years", () => {
    expect(new Set(EMPIRES.map((e) => e.id)).size).toBe(EMPIRES.length);
    for (const e of EMPIRES) {
      expect(existsSync(`public/data/history/${e.id}.json`), e.id).toBe(true);
      const { id, frames } = maps(e.id);
      expect(id).toBe(e.id);
      expect(frames.length, e.id).toBeGreaterThanOrEqual(3);
      frames.forEach((f, i) => {
        if (i) expect(f.from, e.id).toBeGreaterThan(frames[i - 1].from);
        expect(f.rings.length, `${e.id} ${f.from}`).toBeGreaterThan(0);
        for (const r of f.rings) expect(r.length).toBeGreaterThanOrEqual(6);
      });
      expect(e.peak).toBeGreaterThanOrEqual(e.years[0]);
      expect(e.peak).toBeLessThanOrEqual(e.years[1]);
      expect(frames[0].from, e.id).toBeLessThanOrEqual(e.peak);
    }
  });

  it("the Durrani Empire has the borders of its time", () => {
    const { frames } = maps("durrani");
    const y1762 = frameFor(frames, 1762).rings;
    for (const [lat, lon] of [KANDAHAR, KABUL, HERAT, PESHAWAR, MULTAN]) expect(covers(y1762, lat, lon)).toBe(true);
    for (const [lat, lon] of [DELHI, ISFAHAN]) expect(covers(y1762, lat, lon)).toBe(false);
    const late = frameFor(frames, 1822).rings;
    expect(covers(late, ...KABUL)).toBe(true);
    expect(covers(late, ...LAHORE)).toBe(false);
  });

  it("other empires reach the places they are known for", () => {
    const at = (id: string, year: number, place: readonly [number, number]) => covers(frameFor(maps(id).frames, year).rings, place[0], place[1]);
    expect(at("ghaznavid", 1030, [33.55, 68.42])).toBe(true);
    expect(at("ghaznavid", 1030, MASHHAD)).toBe(true);
    expect(at("hotak", 1728, ISFAHAN)).toBe(true);
    expect(at("ghurid", 1203, DELHI)).toBe(true);
    expect(at("timurid", 1405, HERAT)).toBe(true);
    expect(at("kushan", 140, [34.99, 69.31])).toBe(true);
    expect(at("rome", 117, [41.89, 12.49])).toBe(true);
    expect(at("rome", 117, KABUL)).toBe(false);
  });

  it("finds an empire by its Dari and English names", () => {
    for (const e of EMPIRES) {
      for (const n of [e.id, e.fa, e.en]) expect(resolveEmpire(n)?.id, n).toBe(e.id);
    }
    expect(resolveEmpire("Hotaki dynasty")?.id).toBe("hotak");
    expect(resolveEmpire("امپراتوری احمد شاه بابا")?.id).toBe("durrani");
    expect(resolveEmpire("Atlantis")).toBeNull();
  });

  it("picks the map, the capital and the name of the year", () => {
    const frames = [{ from: 10 }, { from: 20 }, { from: 30 }];
    expect(frameFor(frames, 5).from).toBe(10);
    expect(frameFor(frames, 29).from).toBe(20);
    expect(frameFor(frames, 99).from).toBe(30);
    const durrani = resolveEmpire("durrani")!;
    expect(seatFor(durrani, 1762).fa).toBe("کندهار");
    expect(seatFor(durrani, 1792).fa).toBe("کابل");
    expect(nameFor(resolveEmpire("afghanistan")!, 1900)).toBe("امارت افغانستان");
    expect(nameFor(resolveEmpire("afghanistan")!, 1930)).toBe("پادشاهی افغانستان");
    expect(yearLabel(-323)).toBe("۳۲۳ ق.م");
    expect(yearLabel(1747)).toBe("۱۷۴۷ م");
    expect(shamsiLabel(1747)).toContain("۱۱۲۶");
    expect(shamsiLabel(500)).toBeNull();
  });
});

describe("maps the teacher writes", () => {
  it("an old empire gets its year, faded borders of today and a time slider", () => {
    const spec = globe({ title: "x", empires: [{ id: "Durrani Empire", year: 1772 }] });
    expect(spec).toMatchObject({ empires: [{ id: "durrani" }], year: 1772, borders: "faded", focus: null });
    expect(spec.empires[0].year).toBeUndefined();
    expect(timelineOf(spec)).toEqual([1747, 1823]);
    expect(globe({ title: "x", empire: "durrani" }).year).toBe(1762);
    expect(globe({ title: "x", empires: ["durrani"], year: 1500 }).year).toBe(1747);
    expect(globe({ title: "x", empires: ["nowhere"] })).toMatchObject({ empires: [], year: null, borders: "today" });
  });

  it("empires of different times keep their own years", () => {
    const spec = globe({ title: "x", empires: [{ id: "ghaznavid", year: 1030 }, { id: "durrani", year: 1762 }] });
    expect(spec.empires.map((e) => e.year)).toEqual([1030, 1762]);
    expect(timelineOf(spec)).toBeNull();
    expect(timelineOf(globe({ title: "x", empires: ["samanid", "ghaznavid", "ghurid"], year: 1000 }))).toEqual([819, 1215]);
  });

  it("reads areas, provinces, arrows and dated pins, and drops bad ones", () => {
    const spec = globe({
      title: "x",
      areas: [
        { label: "شمال", provinces: ["بلخ", "Jowzjan", "nowhere"] },
        { label: "سه نقطه", points: [[34, 60], [35, 61], [33, 62]] },
        { label: "خالی", points: [[34, 60]] },
        { provinces: ["Kabul"] },
      ],
      arrows: [{ points: [[31.6, 65.7], [34.5, 69.2]], label: "سفر" }, { points: [[1, 2]] }],
      markers: [{ lat: 29.39, lon: 76.97, label: "پانی‌پت", year: 1761 }],
      provinces: true,
    });
    expect(spec.areas.map((a) => a.label)).toEqual(["شمال", "سه نقطه"]);
    expect(spec.areas[0].provinces).toEqual(["Balkh", "Jawzjan"]);
    expect(spec.arrows).toHaveLength(1);
    expect(spec.markers[0].year).toBe(1761);
    expect(spec.view).toBe("map");
  });

  it("the guide for the AI names every empire and province", () => {
    for (const e of EMPIRES) expect(MAP_GUIDE).toContain(`${e.id} `);
    for (const p of Object.keys(PROVINCES)) expect(MAP_GUIDE).toContain(p);
    expect(MAP_GUIDE).not.toMatch(/undefined|NaN/);
  });
});

describe("provinces of Afghanistan", () => {
  const provinces = JSON.parse(readFileSync("public/data/provinces.json", "utf8")) as { name: string; fa: string; rings: number[][] }[];
  const inside = (name: string, lat: number, lon: number) => covers(provinces.find((p) => p.name === name)!.rings, lat, lon);

  it("all 34 are there, in the right place", () => {
    expect(provinces.map((p) => p.name).sort()).toEqual(Object.keys(PROVINCES).sort());
    for (const p of provinces) expect(p.fa).toBe(PROVINCES[p.name][0]);
    expect(inside("Kabul", ...KABUL)).toBe(true);
    expect(inside("Kandahar", ...KANDAHAR)).toBe(true);
    expect(inside("Herat", ...HERAT)).toBe(true);
    expect(inside("Panjshir", 35.31, 69.52)).toBe(true); // بازارک
    expect(inside("Parwan", 35.01, 69.17)).toBe(true); // چاریکار
    expect(inside("Daykundi", 33.72, 66.13)).toBe(true); // نیلی
    expect(inside("Uruzgan", 32.63, 65.87)).toBe(true); // ترین‌کوت
  });

  it("finds a province by either name", () => {
    expect(resolveProvince("ولایت قندهار")).toBe("Kandahar");
    expect(resolveProvince("Maidan Wardak")).toBe("Wardak");
    expect(resolveProvince("sar-e-pul")).toBe("Sar-e Pol");
    expect(resolveProvince("Texas")).toBeNull();
  });
});
