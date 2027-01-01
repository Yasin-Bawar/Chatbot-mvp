import { groupOf, type SimGroup } from "@/lib/visuals/explore";
import type { VisualSpec } from "@/lib/visuals/types";

/**
 * One calm colour per school subject (the same family as the library book
 * covers in lib/subjects.ts, a little darker so it reads well on white).
 */
export interface VisualTheme {
  subject: "math" | "geography" | "space" | "history" | "chemistry" | "physics" | "biology";
  /** Subject name shown on the card and in the header. */
  label: string;
  /** What kind of visual it is, in a word or two. */
  kind: string;
  accent: string;
  accentSoft: string;
  /** The globe sits in dark space; the rest are light, like a textbook page. */
  dark: boolean;
}

const GEOGRAPHY = { subject: "geography", label: "جغرافیه", accent: "#0d9488", accentSoft: "#ccfbf1" } as const;
const HISTORY = { subject: "history", label: "تاریخ", accent: "#b45309", accentSoft: "#fef3c7" } as const;
const CHEMISTRY = { subject: "chemistry", label: "کیمیا", accent: "#7c3aed", accentSoft: "#ede9fe" } as const;
const PHYSICS = { subject: "physics", label: "فزیک", accent: "#0284c7", accentSoft: "#e0f2fe" } as const;
const BIOLOGY = { subject: "biology", label: "بیولوژی", accent: "#16a34a", accentSoft: "#dcfce7" } as const;

const MATH = { subject: "math", label: "ریاضی", accent: "#4f46e5", accentSoft: "#e0e7ff" } as const;
const SPACE = { subject: "space", label: "فضا", accent: "#6d7bf7", accentSoft: "#e0e7ff" } as const;

/** Name and colours of each subject (the «نمایش‌ها» page uses them for its tabs). */
export const SUBJECT_THEMES = { math: MATH, space: SPACE, geography: GEOGRAPHY, history: HISTORY, physics: PHYSICS, chemistry: CHEMISTRY, biology: BIOLOGY } as const;

const OF_GROUP: Record<SimGroup, VisualTheme> = {
  physics: { ...PHYSICS, kind: "آزمایش", dark: false },
  chemistry: { ...CHEMISTRY, kind: "آزمایش", dark: false },
  math: { ...MATH, kind: "شکل زنده", dark: false },
  space: { ...SPACE, kind: "نمایش زنده", dark: true },
  life: { ...BIOLOGY, kind: "نمایش زنده", dark: false },
  earth: { ...GEOGRAPHY, kind: "نمایش زنده", dark: false },
};

export function visualTheme(spec: VisualSpec): VisualTheme {
  if (spec.kind === "globe") return { ...(spec.empires.length ? HISTORY : GEOGRAPHY), kind: spec.empires.length ? "نقشه تاریخی" : "کره زمین", dark: true };
  if (spec.kind === "molecule") return { ...CHEMISTRY, kind: "مولکول", dark: false };
  if (spec.kind === "anatomy") return { ...BIOLOGY, kind: "بدن انسان", dark: false };
  return OF_GROUP[groupOf(spec.type)];
}

/** Light-page ink colours shared by the canvases. */
export const INK = {
  ink: "#1e293b",
  muted: "#64748b",
  faint: "#94a3b8",
  line: "#e2e8f0",
  grid: "#eef2f7",
  page: "#ffffff",
  warm: "#d97706",
};
