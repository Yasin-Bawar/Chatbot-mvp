"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { cn } from "@/lib/utils";
import { pieceAt, splitCaption } from "@/lib/voice/caption";
import { mouth } from "@/lib/voice/mouth";

/**
 * One line of film-style caption. A long sentence is shown piece by piece while
 * it is spoken, so the line never grows. Give it a new `key` for each sentence.
 */
export function Caption({ text, tone, loop }: { text: string; tone: "teacher" | "student" | "error"; loop?: boolean }) {
  const box = useRef<HTMLParagraphElement>(null);
  const [room, setRoom] = useState({ width: 0, font: "" });
  const [at, setAt] = useState(0);

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const observer = new ResizeObserver(() => setRoom({ width: el.clientWidth, font: getComputedStyle(el).font }));
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const pieces = useMemo(() => {
    const g = room.width ? document.createElement("canvas").getContext("2d") : null;
    if (!g) return [text];
    g.font = room.font;
    return splitCaption(text, room.width - 4, (s) => g.measureText(s).width);
  }, [text, room]);

  useEffect(() => {
    if (pieces.length < 2 || tone === "student") return;
    const next = () => {
      if (loop) return setAt((i) => (i + 1) % pieces.length);
      const progress = mouth.progress();
      if (progress !== null) setAt(pieceAt(pieces, progress));
    };
    const timer = setInterval(next, loop ? 2800 : 120);
    return () => clearInterval(timer);
  }, [pieces, loop, tone]);

  // The student's newest words are at the end.
  const shown = tone === "student" ? pieces.length - 1 : Math.min(at, pieces.length - 1);
  return (
    <p ref={box} role={tone === "error" ? "alert" : undefined} title={text} className={cn("lesson-caption", `lesson-caption-${tone}`)}>
      <span key={shown}>{pieces[shown]}</span>
    </p>
  );
}
