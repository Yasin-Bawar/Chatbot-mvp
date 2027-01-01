"use client";

import { AnimatePresence, motion } from "motion/react";
import { Atom, ChevronLeft, ChevronRight, Earth, FlaskConical, Gauge, Leaf, LoaderCircle, Mountain, Orbit, Pause, PersonStanding, Play, Shapes, X } from "lucide-react";
import dynamic from "next/dynamic";
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { findPreset, formulaOf } from "@/lib/visuals/molecules";
import { groupOf, type SimGroup } from "@/lib/visuals/explore";
import { toFaDigits } from "@/lib/persian";
import type { VisualStep } from "@/lib/visuals/change";
import type { VisualSpec } from "@/lib/visuals/types";
import { Markdown } from "@/components/markdown/Markdown";
import { visualTheme } from "./theme";

const Loading = () => (
  <div className="grid h-full place-items-center">
    <LoaderCircle className="size-8 animate-spin opacity-70" />
  </div>
);

// Heavy parts (three.js, map data, the body model) load only when a visual is opened.
const Globe = dynamic(() => import("./Globe"), { ssr: false, loading: Loading });
const Molecule = dynamic(() => import("./Molecule"), { ssr: false, loading: Loading });
const Sim = dynamic(() => import("./Sim"), { ssr: false, loading: Loading });
const Anatomy = dynamic(() => import("./Anatomy"), { ssr: false, loading: Loading });

const GROUP_ICONS: Record<SimGroup, React.ReactNode> = {
  physics: <Gauge />,
  chemistry: <FlaskConical />,
  math: <Shapes />,
  space: <Orbit />,
  life: <Leaf />,
  earth: <Mountain />,
};

export function describeVisual(spec: VisualSpec): { icon: React.ReactNode; note?: string; subtitle?: string } {
  if (spec.kind === "globe") return { icon: <Earth />, note: spec.note };
  if (spec.kind === "molecule") {
    const preset = findPreset(spec.preset ?? spec.title);
    const formula = spec.formula || preset?.formula || (spec.atoms.length ? formulaOf(spec.atoms) : "");
    return { icon: <Atom />, note: spec.note ?? preset?.note, subtitle: formula ? `$\\mathrm{${formula}}$` : undefined };
  }
  if (spec.kind === "anatomy") return { icon: <PersonStanding />, note: spec.note };
  return { icon: GROUP_ICONS[groupOf(spec.type)], note: spec.note };
}

export function visualTitle(spec: VisualSpec): string {
  if (spec.kind === "molecule") return spec.title || findPreset(spec.preset)?.title || "مولکول";
  return spec.title;
}

/** The interactive picture itself; fills its box. */
function VisualPicture({ spec, inLesson }: { spec: VisualSpec; inLesson?: boolean }) {
  if (spec.kind === "globe") return <Globe spec={spec} />;
  if (spec.kind === "molecule") return <Molecule spec={spec} />;
  if (spec.kind === "anatomy") return <Anatomy spec={spec} quiet={inLesson} />;
  // Another experiment starts fresh; the same one with new numbers moves its sliders there.
  return <Sim key={`${spec.type}|${spec.equation ?? ""}|${spec.substance?.name ?? ""}`} spec={spec} accent={visualTheme(spec).accent} />;
}

/** A visual inside another screen (the stage of a voice lesson). */
export function VisualBody({ spec }: { spec: VisualSpec }) {
  const theme = visualTheme(spec);
  return (
    <div
      className="visual-inline"
      data-theme={theme.dark ? "dark" : "light"}
      style={{ "--accent": theme.accent, "--accent-soft": theme.accentSoft } as React.CSSProperties}
    >
      <div className="visual-body">
        <VisualPicture spec={spec} inLesson />
      </div>
    </div>
  );
}

/** The full-screen layer of a visual (shared by the chat cards and the «نمایش‌ها» page). */
export function VisualLayer({ spec, steps, open, onClose }: { spec: VisualSpec | null; steps?: VisualStep[]; open: boolean; onClose: () => void }) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (typeof document === "undefined") return null;
  return createPortal(
    <AnimatePresence>{open && spec && <Overlay spec={spec} steps={steps ?? []} onClose={onClose} />}</AnimatePresence>,
    document.body,
  );
}

function Overlay({ spec: whole, steps, onClose }: { spec: VisualSpec; steps: VisualStep[]; onClose: () => void }) {
  const [step, setStep] = useState(0);
  const spec = steps[step]?.spec ?? whole;
  const info = describeVisual(spec);
  const theme = visualTheme(spec);
  const title = visualTitle(spec);
  const accentStyle = { "--accent": theme.accent, "--accent-soft": theme.accentSoft } as React.CSSProperties;
  return (
    <motion.div
      dir="rtl"
      role="dialog"
      aria-modal="true"
      aria-label={title}
      className="visual-overlay"
      data-theme={theme.dark ? "dark" : "light"}
      style={accentStyle}
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.25 }}
    >
      <div className="visual-overlay-header">
        <button type="button" onClick={onClose} className="visual-icon-btn" aria-label="بستن">
          <X />
        </button>
        <div className="min-w-0 flex-1 text-center">
          <div className="truncate text-[15.5px] font-bold">{title}</div>
          {info.subtitle && (
            <div className="visual-header-formula" dir="ltr">
              <Markdown text={info.subtitle} />
            </div>
          )}
        </div>
        <span className="visual-subject-chip">{theme.label}</span>
      </div>
      <motion.div
        className="visual-body"
        initial={{ scale: 0.98, y: 12 }}
        animate={{ scale: 1, y: 0 }}
        transition={{ type: "spring", stiffness: 260, damping: 28 }}
      >
        <VisualPicture spec={spec} />
      </motion.div>
      {steps.length ? <Steps steps={steps} at={step} onStep={setStep} /> : info.note && <Note text={info.note} />}
    </motion.div>
  );
}

/** A visual that tells a story: the teacher's words for each step, with next, back and play. */
function Steps({ steps, at, onStep }: { steps: VisualStep[]; at: number; onStep: (i: number) => void }) {
  const [playing, setPlaying] = useState(false);
  const last = at === steps.length - 1;
  useEffect(() => {
    if (!playing) return;
    // Long enough to read the words and see the change.
    const t = setTimeout(() => (last ? setPlaying(false) : onStep(at + 1)), Math.min(14, 3.5 + steps[at].text.length * 0.065) * 1000);
    return () => clearTimeout(t);
  }, [playing, at, last, steps, onStep]);
  const go = (i: number) => {
    setPlaying(false);
    onStep(i);
  };
  return (
    <div className="visual-steps">
      <div className="visual-steps-text" aria-live="polite" key={at}>
        <Markdown text={steps[at].text} />
      </div>
      <div className="visual-steps-bar">
        <button type="button" className="visual-icon-btn" onClick={() => go(at - 1)} disabled={at === 0} aria-label="قدم قبلی">
          <ChevronRight />
        </button>
        <button
          type="button"
          className="visual-icon-btn"
          onClick={() => {
            if (!playing && last) onStep(0);
            setPlaying(!playing);
          }}
          aria-label={playing ? "ایست" : "پخش همه قدم‌ها"}
        >
          {playing ? <Pause /> : <Play />}
        </button>
        <span className="visual-steps-dots" aria-label={`قدم ${toFaDigits(String(at + 1))} از ${toFaDigits(String(steps.length))}`}>
          {steps.map((_, i) => (
            <button key={i} type="button" data-active={i === at ? "true" : undefined} onClick={() => go(i)} aria-label={`قدم ${toFaDigits(String(i + 1))}`} />
          ))}
        </span>
        <button type="button" className="visual-steps-next" onClick={() => go(at + 1)} disabled={last}>
          بعدی <ChevronLeft />
        </button>
      </div>
    </div>
  );
}

/** The teacher's note under a visual. On phones it shows two lines; tap to read all. */
function Note({ text }: { text: string }) {
  const [open, setOpen] = useState(false);
  return (
    <div
      className="visual-note"
      data-open={open ? "true" : undefined}
      role="button"
      tabIndex={0}
      aria-expanded={open}
      onClick={() => setOpen((o) => !o)}
      onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && setOpen((o) => !o)}
    >
      <Markdown text={text} />
    </div>
  );
}
