"use client";

import { Pause, Play, RotateCcw, Tags } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { noteAct, noteScreen } from "@/lib/visuals/acts";
import { GRAVITY_PRESETS, initialParams, SIM_PARAMS, temperatureRange, USES_GRAVITY, type ParamDef } from "@/lib/visuals/physics";
import { partOf, PARTS } from "@/lib/visuals/parts";
import { formulaTex, graphFn, solid, SOLIDS, type SolidType } from "@/lib/visuals/shapes";
import type { Cue, SimSpec, SimType } from "@/lib/visuals/types";
import { Markdown } from "@/components/markdown/Markdown";
import { fmt } from "./format";
import { AtomCanvas, atomReadouts } from "./sims/Atom";
import { CircuitCanvas, circuitReadouts } from "./sims/Circuit";
import { CollisionCanvas, collisionReadouts } from "./sims/Collision";
import { FreefallCanvas, freefallReadouts } from "./sims/Freefall";
import { GasCanvas, gasReadouts } from "./sims/Gas";
import { InclineCanvas, inclineReadouts } from "./sims/Incline";
import { LensCanvas, lensReadouts } from "./sims/Lens";
import { CellCanvas, cellReadouts, FlowerCanvas, flowerReadouts, PhotosynthesisCanvas, photosynthesisReadouts } from "./sims/Life";
import { CircleCanvas, circleReadouts, FractionCanvas, fractionReadouts, GraphCanvas, graphReadouts, PythagorasCanvas, pythagorasReadouts, TrigCanvas, trigReadouts } from "./sims/Maths";
import { PendulumCanvas, pendulumReadouts } from "./sims/Pendulum";
import { PhCanvas, phReadouts } from "./sims/Ph";
import {
  ClimateCanvas,
  climateReadouts,
  EarthquakeCanvas,
  earthquakeReadouts,
  LayersCanvas,
  layersReadouts,
  VolcanoCanvas,
  volcanoReadouts,
  WatercycleCanvas,
  watercycleReadouts,
} from "./sims/Planet";
import { ProjectileCanvas, projectileReadouts } from "./sims/Projectile";
import { ReactionCanvas, reactionReadouts } from "./sims/Reaction";
import { RefractionCanvas, refractionReadouts } from "./sims/Refraction";
import { solidCanvas, solidReadouts } from "./sims/Solids";
import {
  DaynightCanvas,
  daynightReadouts,
  EclipseCanvas,
  eclipseReadouts,
  MoonCanvas,
  moonReadouts,
  SeasonsCanvas,
  seasonsReadouts,
  SolarCanvas,
  solarReadouts,
} from "./sims/Space";
import { SpringCanvas, springReadouts } from "./sims/Spring";
import { StatesCanvas, statesReadouts } from "./sims/States";
import type { Readout, SimProps } from "./sims/types";
import { WaveCanvas, waveReadouts } from "./sims/Wave";

type Experiment = {
  Canvas: (props: SimProps) => React.ReactElement;
  readouts: (p: Record<string, number>, spec: SimSpec, sel: string[]) => Readout[];
  /** LaTeX written on the picture. */
  formula?: (spec: SimSpec) => string;
};

const shape = (type: SolidType): Experiment => ({
  Canvas: solidCanvas(type),
  readouts: (p) => solidReadouts(type, p),
  formula: () => solid(type, {}).formulas.map((f) => `$${f}$`).join(" "),
});
const SHAPES = Object.fromEntries(SOLIDS.map((t) => [t, shape(t)])) as Record<SolidType, Experiment>;

const EXPERIMENTS: Record<SimType, Experiment> = {
  projectile: { Canvas: ProjectileCanvas, readouts: projectileReadouts },
  pendulum: { Canvas: PendulumCanvas, readouts: pendulumReadouts },
  incline: { Canvas: InclineCanvas, readouts: inclineReadouts },
  circuit: { Canvas: CircuitCanvas, readouts: circuitReadouts },
  wave: { Canvas: WaveCanvas, readouts: waveReadouts },
  states: { Canvas: StatesCanvas, readouts: (p, spec) => statesReadouts(p, spec.substance) },
  freefall: { Canvas: FreefallCanvas, readouts: freefallReadouts },
  spring: { Canvas: SpringCanvas, readouts: springReadouts },
  collision: { Canvas: CollisionCanvas, readouts: collisionReadouts },
  lens: { Canvas: LensCanvas, readouts: lensReadouts },
  refraction: { Canvas: RefractionCanvas, readouts: refractionReadouts },
  atom: { Canvas: AtomCanvas, readouts: atomReadouts },
  reaction: { Canvas: ReactionCanvas, readouts: (p, spec) => reactionReadouts(p, spec.equation) },
  ph: { Canvas: PhCanvas, readouts: phReadouts },
  gas: { Canvas: GasCanvas, readouts: gasReadouts },
  solar: { Canvas: SolarCanvas, readouts: (p, _, sel) => solarReadouts(p, sel) },
  daynight: { Canvas: DaynightCanvas, readouts: daynightReadouts },
  seasons: { Canvas: SeasonsCanvas, readouts: seasonsReadouts },
  moon: { Canvas: MoonCanvas, readouts: moonReadouts },
  eclipse: { Canvas: EclipseCanvas, readouts: eclipseReadouts },
  ...SHAPES,
  graph: { Canvas: GraphCanvas, readouts: (p, spec) => graphReadouts(p, spec.fn), formula: (spec) => `$y = ${formulaTex(spec.fn ?? "x^2")}$` },
  fraction: { Canvas: FractionCanvas, readouts: fractionReadouts },
  circle: { Canvas: CircleCanvas, readouts: circleReadouts, formula: () => "$C = 2\\pi r$ $A = \\pi r^2$" },
  pythagoras: { Canvas: PythagorasCanvas, readouts: pythagorasReadouts, formula: () => "$a^2 + b^2 = c^2$" },
  trig: { Canvas: TrigCanvas, readouts: trigReadouts },
  cell: { Canvas: CellCanvas, readouts: cellReadouts },
  photosynthesis: {
    Canvas: PhotosynthesisCanvas,
    readouts: photosynthesisReadouts,
    formula: () => "$6\\mathrm{CO_2} + 6\\mathrm{H_2O} \\rightarrow \\mathrm{C_6H_{12}O_6} + 6\\mathrm{O_2}$",
  },
  flower: { Canvas: FlowerCanvas, readouts: flowerReadouts },
  watercycle: { Canvas: WatercycleCanvas, readouts: watercycleReadouts },
  volcano: { Canvas: VolcanoCanvas, readouts: volcanoReadouts },
  earthquake: { Canvas: EarthquakeCanvas, readouts: earthquakeReadouts },
  layers: { Canvas: LayersCanvas, readouts: layersReadouts },
  climate: { Canvas: ClimateCanvas, readouts: climateReadouts },
};

/** Slider definitions, with the temperature range fitted to the substance. */
function paramDefs(spec: SimSpec): ParamDef[] {
  const defs = SIM_PARAMS[spec.type];
  if (spec.type === "graph") {
    // Only the letters of this formula get a slider.
    const letters = graphFn(spec.fn ?? "")?.letters ?? [];
    return defs.filter((d) => d.key === "x" || letters.includes(d.key));
  }
  if (spec.type !== "states" || !spec.substance) return defs;
  const range = temperatureRange(spec.substance.melt, spec.substance.boil);
  return defs.map((d) =>
    d.key === "temperature" ? { ...d, ...range, value: Math.round((spec.substance!.melt + spec.substance!.boil) / 2) } : d,
  );
}

/** Choices side by side (e.g. with or without air). */
function Choice({ def, value, onChange }: { def: ParamDef; value: number; onChange: (v: number) => void }) {
  return (
    <div className="sim-segmented" role="group" aria-label={def.label}>
      {def.options!.map((label, i) => (
        <button
          key={label}
          type="button"
          onClick={() => onChange(i)}
          data-active={Math.round(value) === i ? "true" : undefined}
          aria-pressed={Math.round(value) === i}
        >
          {label}
        </button>
      ))}
    </div>
  );
}

function Slider({ def, value, onChange }: { def: ParamDef; value: number; onChange: (v: number) => void }) {
  const decimals = def.step < 0.1 ? 2 : def.step < 1 ? 1 : 0;
  return (
    <label className="sim-slider">
      <span className="sim-slider-label">{def.label}</span>
      <input
        type="range"
        min={def.min}
        max={def.max}
        step={def.step}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        aria-label={def.label}
      />
      <span className="sim-value">
        {fmt(value, decimals)}
        {def.unit && (
          <small>
            <bdi dir="ltr">{def.unit}</bdi>
          </small>
        )}
      </span>
    </label>
  );
}

/** Where the teacher wants the sliders. */
function paramsOf(spec: SimSpec, defs: ParamDef[]): Record<string, number> {
  const base = initialParams(spec.type, spec.params);
  if (spec.type === "states") {
    const t = defs.find((d) => d.key === "temperature")!;
    base.temperature =
      typeof spec.params.temperature === "number" ? Math.min(t.max, Math.max(t.min, spec.params.temperature)) : t.value;
  }
  return base;
}

/** The teacher moves a slider this long, so that the student sees it happen. */
const SLIDE_MS = 700;

/** Time that runs by itself stands still at a moment the teacher chose, until someone presses play. */
function playsAtFirst(spec: SimSpec & { cue?: Cue }, defs: ParamDef[]): boolean {
  const runner = defs.find((d) => d.run);
  return spec.cue?.play ?? !(runner && (runner.run!.hold || spec.params[runner.key] !== undefined));
}

/** Moves the slider that runs by itself: round and round, or there and back. */
function advance(def: ParamDef, value: number, way: { current: 1 | -1 }, dt: number): number {
  const next = value + def.run!.speed * way.current * dt;
  if (!def.run!.back) return next > def.max ? def.min + (next - def.max) : next;
  if (next >= def.max || next <= def.min) way.current = next >= def.max ? -1 : 1;
  return Math.min(def.max, Math.max(def.min, next));
}

export default function Sim({ spec, accent }: { spec: SimSpec & { cue?: Cue }; accent: string }) {
  const defs = useMemo(() => paramDefs(spec), [spec]);
  const [p, setP] = useState(() => paramsOf(spec, defs));
  const [playing, setPlaying] = useState(() => playsAtFirst(spec, defs));
  const [run, setRun] = useState(0);
  const [sel, setSel] = useState<string[]>(spec.point ?? []);
  // Names would give the answer away while the teacher asks the student to find something.
  const [names, setNames] = useState(!spec.cue?.ask);
  const parts = PARTS[spec.type];
  const runner = defs.find((d) => d.run);

  // The teacher changed the experiment: play, pause and "again" at once…
  const [shown, setShown] = useState(spec);
  if (shown !== spec) {
    setShown(spec);
    if (spec.point?.join() !== shown.point?.join()) setSel(spec.point ?? []);
    if (spec.cue?.ask) setSel(spec.point ?? []);
    if (spec.cue?.ask || shown.cue?.ask) setNames(!spec.cue?.ask);
    if (spec.cue?.play !== undefined) setPlaying(spec.cue.play);
    else if (runner && spec.params[runner.key] !== undefined && spec.params[runner.key] !== shown.params[runner.key]) setPlaying(false);
    if (spec.cue?.restart) {
      setRun(run + 1);
      setPlaying(true);
    }
  }
  // …and the sliders move there.
  const now = useRef(p);
  useEffect(() => {
    now.current = p;
  }, [p]);
  const first = useRef(spec);
  useEffect(() => {
    if (first.current === spec) return;
    first.current = spec;
    const from = now.current;
    const to = paramsOf(spec, defs);
    // Time goes on from where it is, unless the teacher chose a moment.
    const clock = defs.find((d) => d.run);
    if (clock && spec.params[clock.key] === undefined) to[clock.key] = from[clock.key];
    // Things that are counted or switched jump; the others slide.
    const slides = defs.filter((d) => !d.options && d.key !== "z" && Math.abs(to[d.key] - from[d.key]) > d.step);
    const began = performance.now();
    const timer = setInterval(() => {
      const t = Math.min(1, (performance.now() - began) / SLIDE_MS);
      const at = { ...to };
      if (t < 1) for (const d of slides) at[d.key] = from[d.key] + (to[d.key] - from[d.key]) * t * (2 - t);
      setP(at);
      if (t >= 1 || !slides.length) clearInterval(timer);
    }, 30);
    return () => clearInterval(timer);
  }, [spec, defs]);

  // Play moves the slider of time (or of unfolding) by itself.
  const way = useRef<1 | -1>(1);
  useEffect(() => {
    if (!runner || !playing) return;
    let last = performance.now();
    const timer = setInterval(() => {
      const at = performance.now();
      const dt = Math.min(0.1, (at - last) / 1000);
      last = at;
      if (!document.hidden) setP((prev) => ({ ...prev, [runner.key]: advance(runner, prev[runner.key], way, dt) }));
    }, 33);
    return () => clearInterval(timer);
  }, [runner, playing]);

  const pick = useCallback(
    (id: string) => {
      setSel((now) => (now.length === 1 && now[0] === id ? [] : [id]));
      noteAct("part", `tapped «${partOf(spec.type, id)?.fa ?? id}» (${id})`);
    },
    [spec.type],
  );

  const { Canvas, readouts, formula } = EXPERIMENTS[spec.type];
  const values = readouts(p, spec, sel);
  const about = sel.length === 1 ? partOf(spec.type, sel[0]) : undefined;
  const hasGravity = USES_GRAVITY.includes(spec.type);

  // The teacher works with the numbers on the screen, not with its own estimates.
  useEffect(() => {
    const used = new Set([...defs.filter((d) => !d.when || d.when(p)).map((d) => d.key), "g"]);
    const settings = Object.entries(p)
      .filter(([k]) => used.has(k))
      .map(([k, v]) => `${k}=${Number(v.toFixed(2))}`);
    if (spec.fn) settings.unshift(`y=${spec.fn}`);
    if (sel.length) settings.push(`pointed out: ${sel.join(", ")}`);
    const results = readouts(p, spec, sel).map((r) => `${r.label} ${r.value}${r.unit ? ` ${r.unit}` : ""}`);
    noteScreen(`${spec.type} ${settings.join(" ")}${results.length ? ` → ${results.join("، ")}` : ""}`);
  }, [p, spec, sel, defs, readouts]);

  return (
    <div className="sim-box">
    <div className="sim-layout">
      <div className="sim-canvas">
        <Canvas p={p} playing={playing} run={run} accent={accent} substance={spec.substance} equation={spec.equation} fn={spec.fn} sel={sel} pick={pick} names={names} />
        {formula && (
          <div className="sim-formula" dir="ltr">
            <Markdown text={formula(spec)} />
          </div>
        )}
      </div>

      <div className="sim-panel">
        <div className="sim-top">
          <div className="sim-stats">
            {values.map((r) => (
              <span key={r.label} className="sim-stat" data-tone={r.tone}>
                {r.label}
                <b>{r.value}</b>
                {r.unit && (
                  <small>
                    <bdi dir="ltr">{r.unit}</bdi>
                  </small>
                )}
              </span>
            ))}
          </div>
          {parts && parts.length > 2 && (
            <button
              type="button"
              onClick={() => setNames((x) => !x)}
              className="visual-icon-btn"
              data-active={names ? "true" : undefined}
              aria-pressed={names}
              aria-label="نام‌ها"
            >
              <Tags />
            </button>
          )}
          <button
            type="button"
            onClick={() => setPlaying((x) => !x)}
            className="visual-icon-btn visual-icon-btn-primary"
            aria-label={playing ? "توقف" : "ادامه"}
          >
            {playing ? <Pause className="fill-current" /> : <Play className="fill-current" />}
          </button>
          <button
            type="button"
            onClick={() => {
              setRun((r) => r + 1);
              if (runner) setP((prev) => ({ ...prev, [runner.key]: runner.min }));
              way.current = 1;
              setPlaying(true);
            }}
            className="visual-icon-btn"
            aria-label="از نو"
          >
            <RotateCcw />
          </button>
        </div>

        {about && (
          <p className="sim-about" role="status">
            <b>{about.fa}:</b> {about.about}
          </p>
        )}

        {defs.map((def) => {
          if (def.when && !def.when(p)) return null;
          const Control = def.options ? Choice : Slider;
          return (
            <Control key={def.key} def={def} value={p[def.key]} onChange={(v) => {
                if (def.run) setPlaying(false);
                setP((prev) => ({ ...prev, [def.key]: v }));
                noteAct(def.key, `set «${def.label}» to ${def.options ? `«${def.options[Math.round(v)]}»` : `${v}${def.unit ? ` ${def.unit}` : ""}`}`);
              }} />
          );
        })}

        {hasGravity && (
          <div className="sim-segmented" role="group" aria-label="جاذبه">
            {GRAVITY_PRESETS.map((g) => (
              <button
                key={g.label}
                type="button"
                onClick={() => {
                  setP((prev) => ({ ...prev, g: g.g }));
                  noteAct("g", `chose the gravity of «${g.label}»`);
                }}
                data-active={Math.abs(p.g - g.g) < 0.05 ? "true" : undefined}
                aria-pressed={Math.abs(p.g - g.g) < 0.05}
              >
                {g.label}
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
    </div>
  );
}
