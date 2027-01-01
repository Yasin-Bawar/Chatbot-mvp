import { parseLooseJson } from "@/lib/json-repair";
import { resolveEmpire } from "./history";
import { liftSimFields, parseRaw } from "./parse";
import { SIM_PARAMS } from "./physics";
import type { GlobeSpec, MoleculeSpec, SimSpec, VisualKind, VisualSpec } from "./types";

/**
 * Changes a visual that is already on screen: `@change {json}` in a voice lesson,
 * or one step of a visual in the chat. A field of the change replaces that field;
 * on a map, "add" and "remove" work on its lists. The result goes through the
 * normal parser, so a bad change can never break the picture.
 */

type Raw = Record<string, unknown>;
const isObj = (v: unknown): v is Raw => typeof v === "object" && v !== null && !Array.isArray(v);
const list = (v: unknown): unknown[] => (v === undefined || v === null ? [] : Array.isArray(v) ? v : [v]);

/** Everything on a map that is a list. */
const LISTS = ["highlight", "markers", "routes", "empires", "areas", "arrows"] as const;
type ListName = (typeof LISTS)[number];
const LIST_ALIASES: Record<string, ListName> = { places: "markers", empire: "empires", area: "areas", marker: "markers", arrow: "arrows", route: "routes" };

const key = (v: unknown) => String(v ?? "").trim().toLowerCase();
/** Every name a thing on the map can be called by. */
function namesOf(name: ListName, item: unknown): string[] {
  const raw = isObj(item) ? [item.id, item.name, item.label] : [item];
  const names = raw.filter((x) => typeof x === "string").map(key);
  const empire = name === "empires" ? names.map((n) => resolveEmpire(n)?.id).find(Boolean) : undefined;
  return empire ? [...names, empire] : names;
}

function changeGlobe(spec: GlobeSpec, change: Raw): Raw {
  const { add, remove, ...rest } = change;
  const fields: Raw = {};
  for (const [k, v] of Object.entries(rest)) fields[LIST_ALIASES[k] ?? (k === "center" ? "focus" : k)] = v;
  const base: Raw = { ...spec };
  // These two follow from the rest unless the teacher sets them.
  if (spec.borders === (spec.empires.length ? "faded" : "today")) delete base.borders;
  // A new year for the whole map also moves the empires that had a year of their own.
  if (fields.year !== undefined && fields.empires === undefined) base.empires = spec.empires.map(({ id, label, color }) => ({ id, label, color }));

  let moved = LISTS.some((name) => fields[name] !== undefined) || fields.provinces === true;
  const out: Raw = { ...base, ...fields };
  if (isObj(add)) {
    for (const [k, v] of Object.entries(add)) {
      const name = LIST_ALIASES[k] ?? (k as ListName);
      if (!LISTS.includes(name)) continue;
      const added = list(v);
      const names = new Set(added.flatMap((x) => namesOf(name, x)));
      // Something with the same name is replaced, not drawn twice.
      out[name] = [...list(out[name]).filter((x) => !namesOf(name, x).some((n) => names.has(n))), ...added];
      moved = true;
    }
  }
  const gone = new Set(list(remove).flatMap((n) => [key(n), resolveEmpire(key(n))?.id ?? key(n)]));
  for (const name of LISTS) {
    if (gone.has("all") || gone.has(name)) out[name] = [];
    else if (gone.size) out[name] = list(out[name]).filter((x) => !namesOf(name, x).some((n) => gone.has(n)));
  }
  // Without a place to look at, the map fits itself around everything on it.
  if (moved && fields.focus === undefined) out.focus = null;
  return out;
}

const SIM_WORDS = new Set(["title", "note", "type", "params", "substance", "equation", "reaction", "element"]);

function changeSim(spec: SimSpec, raw: Raw): Raw {
  const change = liftSimFields(raw);
  const params: Raw = { ...spec.params, ...(isObj(change.params) ? change.params : {}) };
  // {"angle": 60} works as well as {"params": {"angle": 60}}.
  for (const [k, v] of Object.entries(change)) if (typeof v === "number" && !SIM_WORDS.has(k)) params[k] = v;
  if (change.element !== undefined) delete params.z;
  const out: Raw = { ...spec, ...change, params };
  if (change.reaction !== undefined && change.equation === undefined) delete out.equation;
  // "Plant cell" is no title for an animal cell, nor "angle 30" for an angle of 60: then the old title goes.
  const numbered = /\d|[۰-۹]/.test(spec.title);
  const other =
    (change.fn !== undefined && change.fn !== spec.fn) ||
    SIM_PARAMS[spec.type].some((d) => (d.options || numbered) && params[d.key] !== undefined && Number(params[d.key]) !== (spec.params[d.key] ?? d.value));
  if (other && change.title === undefined) delete out.title;
  return out;
}

function changeMolecule(spec: MoleculeSpec, change: Raw): Raw {
  const other = ["preset", "molecule", "name", "atoms"].some((k) => change[k] !== undefined);
  return other ? change : { ...spec, ...change };
}

export function applyChange(spec: VisualSpec, change: unknown): VisualSpec | null {
  const c = typeof change === "string" ? parseLooseJson<unknown>(change) : change;
  if (!isObj(c)) return null;
  // One-time orders (play, restart, …) belong to the change that gave them.
  const now = { ...spec };
  delete now.cue;

  let raw: Raw;
  if (now.kind === "globe") raw = changeGlobe(now, c);
  else if (now.kind === "sim") raw = c.type !== undefined && c.type !== now.type ? c : changeSim(now, c);
  else if (now.kind === "molecule") raw = changeMolecule(now, c);
  else {
    const { focus, ...fields } = c;
    if (focus !== undefined && fields.highlight === undefined) fields.highlight = focus;
    raw = { ...now, ...fields };
    // Organs belong to a system: a new one of either decides the other.
    if (fields.system !== undefined && fields.highlight === undefined) raw.highlight = [];
    if (fields.highlight !== undefined && fields.system === undefined) delete raw.system;
  }
  const next = parseRaw(now.kind, raw);
  return next && JSON.stringify(next) !== JSON.stringify(now) ? next : null;
}

/** One step of a visual in the chat: a few words, and how the visual looks at that moment. */
export interface VisualStep {
  text: string;
  spec: VisualSpec;
}

/** A visual with its steps (each one changes what the step before it showed). */
export function parseShow(kind: VisualKind, source: string): { spec: VisualSpec; steps: VisualStep[] } | null {
  const o = parseLooseJson<unknown>(source);
  if (!isObj(o)) return null;
  const spec = parseRaw(kind, o);
  if (!spec) return null;
  const steps: VisualStep[] = [];
  let at = spec;
  for (const raw of list(o.steps).slice(0, 12)) {
    if (!isObj(raw)) continue;
    const { text, note, ...change } = raw;
    const words = [text, note].find((t) => typeof t === "string" && t.trim()) as string | undefined;
    if (!words) continue;
    at = applyChange(at, isObj(change.change) ? change.change : change) ?? at;
    steps.push({ text: words.trim().slice(0, 400), spec: at });
  }
  return { spec, steps: steps.length > 1 ? steps : [] };
}
