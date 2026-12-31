"use client";

import { Crosshair, Flag, Map as MapIcon, Pause, Play, Satellite, Search, Tags, X } from "lucide-react";
import { useEffect, useEffectEvent, useMemo, useRef, useState } from "react";
import { EMPIRE_BY_ID, frameFor, nameFor, shamsiLabel, timelineOf, yearLabel } from "@/lib/visuals/history";
import { noteAct } from "@/lib/visuals/acts";
import type { Cue, GlobeSpec } from "@/lib/visuals/types";
import { faName, flagStyle, searchCountries, type CountryInfo } from "./flags";
import { AREA_COLORS, createGlobe, type GlobeEngine } from "./globe-engine";
import { loadEmpire, type EmpireMaps } from "./map-data";
import type { View } from "./map-paint";
import { easeInOut, NoWebGLError } from "./stage";
import { VisualError } from "./VisualError";

/**
 * The 3D Earth and its controls. Two looks:
 * - "satellite": NASA Blue Marble photo with relief (public domain), with the
 *   borders drawn on top;
 * - "map": a clean political map.
 * On top of today's countries it can show old empires with a time slider, areas
 * and arrows of the teacher, and Afghanistan's provinces. "Countries" mode names
 * every country with its flag. The drawing itself is in globe-engine.ts.
 */
export default function Globe({ spec }: { spec: GlobeSpec & { cue?: Cue } }) {
  const mountRef = useRef<HTMLDivElement>(null);
  const engine = useRef<GlobeEngine | null>(null);
  const [status, setStatus] = useState<"loading" | "ready" | "nowebgl" | "error">("loading");
  // Names would give the answer away while the teacher asks the student to find a place.
  const [labels, setLabels] = useState(!spec.cue?.ask);
  const [view, setView] = useState<View>(spec.view);
  // "Countries" mode: every country with its flag; tap or search to pick one.
  const [countriesOn, setCountriesOn] = useState(spec.countries);
  const [picked, setPicked] = useState<CountryInfo | null>(null);
  const [query, setQuery] = useState("");
  const [year, setYear] = useState(spec.year);
  const [playing, setPlaying] = useState(spec.cue?.play ?? false);
  /** The teacher chose another year: the map goes there through the years between. */
  const [goal, setGoal] = useState<number | null>(null);
  const [maps, setMaps] = useState<Record<string, EmpireMaps>>({});
  const results = useMemo(() => searchCountries(query), [query]);
  const timeline = useMemo(() => timelineOf(spec), [spec]);

  // The teacher changed the map: follow it.
  const [shown, setShown] = useState(spec);
  if (shown !== spec) {
    setShown(spec);
    if (shown.view !== spec.view) setView(spec.view);
    if (shown.countries !== spec.countries) setCountriesOn(spec.countries);
    const same = JSON.stringify(shown.empires) === JSON.stringify(spec.empires);
    if (same && year !== null && spec.year !== null && timeline && !spec.cue?.play) setGoal(spec.year);
    else {
      setGoal(null);
      setYear(spec.year);
    }
    setPlaying(spec.cue?.play ?? false);
    if (spec.cue?.ask || shown.cue?.ask) setLabels(!spec.cue?.ask);
  }

  const build = useEffectEvent((mount: HTMLDivElement) =>
    createGlobe(
      mount,
      {
        onReady: () => setStatus("ready"),
        onError: () => setStatus("error"),
        onPick: setPicked,
        onTap: (what) => {
          setLabels(true);
          noteAct("place", `tapped ${what}`);
        },
      },
      spec,
    ),
  );
  useEffect(() => {
    if (!mountRef.current) return;
    try {
      engine.current = build(mountRef.current);
    } catch (err) {
      queueMicrotask(() => setStatus(err instanceof NoWebGLError ? "nowebgl" : "error"));
      return;
    }
    return () => {
      engine.current?.dispose();
      engine.current = null;
    };
  }, []);

  useEffect(() => engine.current?.update(spec), [spec]);
  useEffect(() => engine.current?.setYear(year), [year]);
  useEffect(() => engine.current?.setView(view), [view]);
  useEffect(() => engine.current?.setLabels(labels), [labels]);

  // The legend names the year of the map that is really on screen.
  useEffect(() => {
    let live = true;
    for (const { id } of spec.empires) {
      loadEmpire(id).then(
        (m) => live && setMaps((all) => (all[id] ? all : { ...all, [id]: m })),
        () => {}, // the engine reports it
      );
    }
    return () => {
      live = false;
    };
  }, [spec.empires]);

  useEffect(() => {
    if (!playing || !timeline) return;
    const [from, to] = timeline;
    const seconds = Math.min(24, Math.max(9, (to - from) / 25));
    const began = performance.now();
    const first = year === null || year >= to ? from : year;
    const timer = setInterval(() => {
      const next = Math.round(first + ((performance.now() - began) / 1000 / seconds) * (to - from));
      setYear(Math.min(to, next));
      if (next >= to) setPlaying(false);
    }, 80);
    return () => clearInterval(timer);
    // `year` is only the starting point; it changes while playing.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [playing, timeline]);

  useEffect(() => {
    if (goal === null || playing) return;
    const from = year ?? goal;
    const began = performance.now();
    const timer = setInterval(() => {
      const t = Math.min(1, (performance.now() - began) / 1400);
      setYear(Math.round(from + (goal - from) * easeInOut(t)));
      if (t >= 1) setGoal(null);
    }, 60);
    return () => clearInterval(timer);
    // `year` is only the starting point; it changes on the way.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [goal, playing]);

  /** The student moved the map to a year. */
  const pickYear = (next: number) => {
    setPlaying(false);
    setGoal(null);
    setYear(next);
    noteAct("year", `moved the map to the year ${next < 0 ? `${-next} BC` : next}`);
  };

  const toggleCountries = () => {
    const next = !countriesOn;
    setCountriesOn(next);
    engine.current?.showCountries(next);
    if (!next) setQuery("");
  };
  const choose = (c: CountryInfo) => {
    engine.current?.pick(c.name);
    setQuery("");
  };

  if (status === "nowebgl") return <VisualError kind="nowebgl" />;
  if (status === "error") return <VisualError kind="error" />;

  const legend = [
    ...spec.empires.flatMap((e) => {
      const empire = EMPIRE_BY_ID.get(e.id);
      if (!empire) return [];
      const at = e.year ?? year ?? empire.peak;
      if (spec.empires.length > 1 && e.year === undefined && (at < empire.years[0] || at > empire.years[1])) return [];
      const frames = maps[e.id]?.frames;
      return [{ key: e.id, color: e.color ?? empire.color, name: e.label ?? nameFor(empire, at), extra: frames ? `نقشه ${yearLabel(frameFor(frames, at).from)}` : "" }];
    }),
    ...spec.areas.map((a, i) => ({ key: `area-${i}`, color: a.color ?? AREA_COLORS[i % AREA_COLORS.length], name: a.label, extra: a.points.length ? "تقریبی" : "" })),
  ];

  return (
    <div className="relative h-full w-full" data-timeline={timeline ? "true" : undefined}>
      <div ref={mountRef} className="visual-stage" />
      {status === "loading" && <div className="visual-loading">…</div>}
      {countriesOn && status === "ready" && (
        <div className="globe-search">
          <label>
            <Search />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && results[0] && choose(results[0])}
              placeholder="جستجوی کشور…"
              aria-label="جستجوی کشور"
            />
            {query && (
              <button type="button" onClick={() => setQuery("")} aria-label="پاک کردن">
                <X />
              </button>
            )}
          </label>
          {results.length > 0 && (
            <div className="globe-search-results">
              {results.map((c) => (
                <button key={c.name} type="button" onClick={() => choose(c)}>
                  {c.flag !== null && <span className="flag" style={flagStyle(c.flag, 24)} />}
                  <span>{faName(c.name)}</span>
                </button>
              ))}
            </div>
          )}
        </div>
      )}
      {picked && countriesOn && (
        <div className="globe-country-card" role="status">
          {picked.flag !== null && <span className="flag" style={flagStyle(picked.flag, 64)} />}
          <div className="min-w-0">
            <b>{faName(picked.name)}</b>
            <small dir="ltr">{picked.name}</small>
          </div>
          <button type="button" onClick={() => engine.current?.pick(null)} aria-label="بستن">
            <X />
          </button>
        </div>
      )}
      {!countriesOn && legend.length > 0 && (
        <div className="globe-legend">
          <ul>
            {legend.map((l) => (
              <li key={l.key}>
                <i style={{ background: l.color }} />
                <b>{l.name}</b>
                {l.extra && <small>{l.extra}</small>}
              </li>
            ))}
          </ul>
          {spec.empires.length > 0 && <p>سرحدهای تاریخی تقریبی است</p>}
        </div>
      )}
      {timeline && year !== null && (
        <div className="globe-time">
          <button type="button" onClick={() => setPlaying((p) => !p)} aria-label={playing ? "ایست" : "پخش سال‌ها"}>
            {playing ? <Pause /> : <Play />}
          </button>
          <input
            type="range"
            min={timeline[0]}
            max={timeline[1]}
            value={Math.min(timeline[1], Math.max(timeline[0], year))}
            onChange={(e) => pickYear(Number(e.target.value))}
            aria-label="سال"
            aria-valuetext={yearLabel(year)}
          />
          <output>
            <b>{yearLabel(year)}</b>
            {shamsiLabel(year) && <small>{shamsiLabel(year)}</small>}
          </output>
        </div>
      )}
      <div className="visual-tools">
        <button
          type="button"
          onClick={toggleCountries}
          className="visual-icon-btn"
          data-active={countriesOn ? "true" : undefined}
          aria-pressed={countriesOn}
          aria-label="کشورها و بیرق‌ها"
          title="کشورها و بیرق‌ها"
        >
          <Flag />
        </button>
        <button type="button" onClick={() => engine.current?.home()} className="visual-icon-btn" aria-label="برگشت به مرکز" title="مرکز">
          <Crosshair />
        </button>
        <button
          type="button"
          onClick={() => setLabels((l) => !l)}
          className="visual-icon-btn"
          data-active={labels ? "true" : undefined}
          aria-pressed={labels}
          aria-label="نام‌ها"
          title="نام‌ها"
        >
          <Tags />
        </button>
        <button
          type="button"
          onClick={() => setView((v) => (v === "satellite" ? "map" : "satellite"))}
          className="visual-icon-btn"
          aria-label={view === "satellite" ? "نقشه سیاسی" : "تصویر ماهواره‌ای"}
          title={view === "satellite" ? "نقشه" : "ماهواره"}
        >
          {view === "satellite" ? <MapIcon /> : <Satellite />}
        </button>
      </div>
      <div className="visual-credit">
        {view === "satellite" ? "تصویر زمین: NASA" : "Natural Earth"}
        {spec.empires.length > 0 && (
          <>
            {" · "}
            <a href="https://github.com/Seshat-Global-History-Databank/cliopatria" target="_blank" rel="noreferrer">
              سرحدها: Cliopatria، CC BY 4.0
            </a>
          </>
        )}
      </div>
    </div>
  );
}
