"use client";

import { BRAND } from "@/lib/brand";
import { ArrowRight, Keyboard, LoaderCircle, MessagesSquare, Mic, MicOff, PhoneOff, Send, Undo2 } from "lucide-react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { parseBoard } from "@/lib/board/parse";
import { stepDuration, writeDuration } from "@/lib/board/timing";
import { useChatStore } from "@/lib/chat/store";
import { castById } from "@/lib/cast";
import { CastButton, useCast } from "./CastPicker";
import type { Teacher } from "@/lib/teachers";
import { createVoiceEngine, type Listener, type VoiceEngine } from "@/lib/voice/engines";
import { unlockAudio } from "@/lib/voice/server-engine";
import { boardRaw, soundsLikeEcho, TeacherStream, type TeacherChunk } from "@/lib/voice/stream";
import { cn } from "@/lib/utils";
import { parseVisual } from "@/lib/visuals/parse";
import { VISUAL_LANGS, type VisualKind, type VisualSpec } from "@/lib/visuals/types";
import { StepView } from "@/components/board/Board";
import { ChalkText, ChalkWrite } from "@/components/board/Chalk";
import { Orb } from "@/components/ui/Orb";
import { VisualBody, visualTitle } from "@/components/visuals/VisualLayer";
import type { BoardSide, Mood } from "./rig";

// three.js and the character load after the page itself, so the lesson opens fast on slow internet.
const TeacherAvatar = dynamic(() => import("./TeacherAvatar"), {
  ssr: false,
  loading: () => (
    <div className="avatar">
      <Orb size={72} busy />
    </div>
  ),
});

/**
 * A live voice lesson: the student talks (or types), the teacher answers aloud
 * sentence by sentence, as a 3D character that writes on the board or puts a 3D
 * visual on the stage. Talking while the teacher speaks interrupts it, like in a
 * real class.
 */

type Status = "idle" | "connecting" | "listening" | "thinking" | "speaking";
type Line = { role: "student" | "teacher"; text: string; cut?: boolean };
type Turn = { role: "user" | "assistant"; text: string };

const STATUS_TEXT: Record<Status, string> = {
  idle: "یک موضوع را انتخاب کنید یا «شروع درس» را بزنید",
  connecting: "در حال وصل شدن…",
  listening: "گوش می‌دهم… صحبت کنید",
  thinking: "فکر می‌کنم…",
  speaking: "هر وقت خواستید، وسط حرفم صحبت کنید",
};

/** Wait this long after the student's words arrive before answering (the server engine already waited for a pause). */
const END_OF_TURN_MS = { browser: 900, azure: 700, server: 150 } as const;

/** The teacher is glad about the student's answer. */
const PRAISE = /آفرین|احسنت|عالی|بسیار خوب|خیلی خوب|شاباس|ډېر ښه|well done|great|excellent/i;

/** Upright phones have the board above the teacher; everywhere else it is beside it. */
const UPRIGHT = "(max-width: 899px) and (orientation: portrait)";
const useUpright = () =>
  useSyncExternalStore(
    (changed) => {
      const m = window.matchMedia(UPRIGHT);
      m.addEventListener("change", changed);
      return () => m.removeEventListener("change", changed);
    },
    () => window.matchMedia(UPRIGHT).matches,
    () => false,
  );

export function VoiceLesson({ teacher }: { teacher: Teacher }) {
  const studentName = useChatStore((s) => s.settings.studentName);
  const cast = useCast();
  const man = useRef(false);
  useEffect(() => {
    man.current = castById(cast ?? undefined).man;
  }, [cast]);
  const [status, setStatus] = useState<Status>("idle");
  const [lines, setLines] = useState<Line[]>([]);
  const [partial, setPartial] = useState("");
  const [board, setBoard] = useState<string[]>([]);
  // Bumped when the board is wiped, so new steps get fresh keys (and write themselves again).
  const [boardGen, setBoardGen] = useState(0);
  const [visual, setVisual] = useState<VisualSpec | null>(null);
  const [glad, setGlad] = useState(false);
  const [pointing, setPointing] = useState(false);
  const [micOn, setMicOn] = useState(true);
  const [engineInfo, setEngineInfo] = useState<{ kind: string; canListen: boolean; canSpeak: boolean } | null>(null);
  const [error, setError] = useState("");
  const [typed, setTyped] = useState("");
  const [showKeyboard, setShowKeyboard] = useState(false);
  /** The whole conversation, above the caption. */
  const [showAll, setShowAll] = useState(false);

  const engine = useRef<VoiceEngine | null>(null);
  const history = useRef<Turn[]>([]);
  const turnId = useRef(0);
  const abort = useRef<AbortController | null>(null);
  const liveRaw = useRef<string | null>(null);
  const speaking = useRef("");
  const statusRef = useRef<Status>("idle");
  const heard = useRef("");
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const interruptedRef = useRef(false);
  const captions = useRef<HTMLDivElement>(null);
  const boardBox = useRef<HTMLDivElement>(null);
  const pointTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const upright = useUpright();

  const micOnRef = useRef(micOn);
  const set = (s: Status) => {
    statusRef.current = s;
    setStatus(s);
  };

  useEffect(() => {
    const el = captions.current;
    el?.scrollTo({ top: el.scrollHeight, behavior: "smooth" });
  }, [lines, showAll]);

  /** The teacher turns to the board and points at it for a while. */
  const point = useCallback((seconds: number) => {
    if (pointTimer.current) clearTimeout(pointTimer.current);
    setPointing(true);
    pointTimer.current = setTimeout(() => setPointing(false), Math.min(9, Math.max(3, seconds)) * 1000);
  }, []);

  /** Stops the teacher mid-answer (the student started talking). */
  const interrupt = useCallback(() => {
    if (statusRef.current !== "thinking" && statusRef.current !== "speaking") return;
    turnId.current++;
    abort.current?.abort();
    engine.current?.stopSpeaking();
    if (liveRaw.current !== null) {
      history.current.push({ role: "assistant", text: `${liveRaw.current}\n[the student interrupted here]` });
      liveRaw.current = null;
    }
    setLines((l) => {
      const last = l[l.length - 1];
      return last?.role === "teacher" ? [...l.slice(0, -1), { ...last, cut: true }] : l;
    });
    interruptedRef.current = true;
    set("listening");
  }, []);

  const send = useCallback(
    async (text: string, hidden = false) => {
      const id = ++turnId.current;
      const said = interruptedRef.current ? `[interrupted] ${text}` : text;
      interruptedRef.current = false;
      history.current.push({ role: "user", text: said });
      if (!hidden) setLines((l) => [...l, { role: "student", text }]);
      setLines((l) => [...l, { role: "teacher", text: "" }]);
      setError("");
      set("thinking");

      const ctrl = new AbortController();
      abort.current = ctrl;
      liveRaw.current = "";
      const parser = new TeacherStream();
      let queue = Promise.resolve();

      const take = (c: TeacherChunk) => {
        if (c.clear) {
          setBoard([]);
          setBoardGen((g) => g + 1);
        }
        if (c.board.length || c.clear) setVisual(null); // back to the board
        if (c.board.length) {
          setBoard((b) => [...b, ...c.board]);
          const steps = parseBoard(boardRaw(c.board)).steps;
          point(steps.reduce((sum, step) => sum + stepDuration(step), 2));
        }
        if (c.show && VISUAL_LANGS.includes(c.show.kind as VisualKind)) {
          const spec = parseVisual(c.show.kind as VisualKind, c.show.json);
          if (spec) {
            setVisual(spec);
            point(5);
          }
        }
        for (const sentence of c.speech) {
          engine.current?.prefetch?.(sentence); // prepare the voice while earlier sentences play
          queue = queue.then(async () => {
            if (turnId.current !== id) return;
            speaking.current = sentence;
            setLines((l) => {
              const last = l[l.length - 1];
              return last?.role === "teacher" ? [...l.slice(0, -1), { ...last, text: `${last.text} ${sentence}`.trim() }] : l;
            });
            set("speaking");
            setGlad(PRAISE.test(sentence));
            await engine.current?.speak(sentence);
            const failed = engine.current?.speakError?.();
            if (failed) setError(failed);
          });
        }
      };

      try {
        const res = await fetch("/api/teacher", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ teacher: teacher.id, messages: history.current }),
          signal: ctrl.signal,
        });
        if (!res.ok || !res.body) {
          const data = (await res.json().catch(() => null)) as { message?: string } | null;
          throw Object.assign(new Error(`teacher ${res.status}`), { userMessage: data?.message });
        }
        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        for (;;) {
          const { done, value } = await reader.read();
          if (done) break;
          const chunk = decoder.decode(value, { stream: true });
          if (turnId.current !== id) return;
          liveRaw.current = (liveRaw.current ?? "") + chunk;
          take(parser.push(chunk));
        }
        take(parser.flush());
        if (turnId.current !== id) return;
        history.current.push({ role: "assistant", text: liveRaw.current ?? "" });
        liveRaw.current = null;
        await queue;
        if (turnId.current === id) set(engine.current?.canListen && micOnRef.current ? "listening" : "idle");
      } catch (err) {
        if (turnId.current !== id) return;
        console.error(err);
        liveRaw.current = null;
        setError((err as { userMessage?: string }).userMessage ?? "جواب نرسید. انترنت را بررسی کنید و دوباره بگویید.");
        set(engine.current?.canListen && micOnRef.current ? "listening" : "idle");
      }
    },
    [teacher.id, point],
  );

  /** What the student said, once they pause. */
  const heardFinal = useCallback(
    (text: string) => {
      const busy = statusRef.current === "speaking" || statusRef.current === "thinking";
      if (busy && soundsLikeEcho(text, speaking.current)) return; // the teacher's own voice
      if (busy) interrupt();
      heard.current = `${heard.current} ${text}`.trim();
      setPartial("");
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(
        () => {
          const said = heard.current;
          heard.current = "";
          if (said) void send(said);
        },
        END_OF_TURN_MS[engine.current?.kind ?? "browser"],
      );
    },
    [interrupt, send],
  );

  const heardPartial = useCallback(
    (text: string) => {
      const busy = statusRef.current === "speaking" || statusRef.current === "thinking";
      if (busy && (text.trim().length < 6 || soundsLikeEcho(text, speaking.current))) {
        if (text === "…") setPartial(text); // server engine: "listening to you"
        return;
      }
      if (busy) interrupt();
      setPartial(text);
      if (timer.current && text.trim()) clearTimeout(timer.current); // still talking
    },
    [interrupt],
  );

  /** The student started talking (server engine: known before their words are). */
  const heardStart = useCallback(() => {
    const busy = statusRef.current === "speaking" || statusRef.current === "thinking";
    if (busy) interrupt();
    if (timer.current) clearTimeout(timer.current);
  }, [interrupt]);

  const listener = (): Listener => ({
    onSpeechStart: heardStart,
    onPartial: heardPartial,
    onFinal: heardFinal,
    onError: (m) => {
      setError(m);
      setShowKeyboard(true);
    },
  });

  const start = async (topic?: string) => {
    if (statusRef.current !== "idle") return;
    unlockAudio(); // must happen inside the tap, before anything async (iPhones)
    setError("");
    setBoard([]);
    setVisual(null);
    setLines([]);
    history.current = [];
    set("connecting");
    const opening = ++turnId.current;
    try {
      const e = await createVoiceEngine(() => man.current);
      if (turnId.current !== opening) {
        e.dispose();
        return;
      }
      engine.current = e;
      setEngineInfo({ kind: e.kind, canListen: e.canListen, canSpeak: e.canSpeak });
      if (!e.canListen) setShowKeyboard(true);
      if (e.canListen && micOnRef.current) {
        await e.listen(listener());
      }
      const name = studentName?.trim();
      if (turnId.current !== opening) return; // left while connecting
      if (topic) setLines((l) => [...l, { role: "student", text: topic }]);
      void send(`[start${topic ? `: ${topic}` : ""}]${name ? ` The student's name is ${name}.` : ""}`, true);
    } catch (err) {
      console.error(err);
      setError("درس شروع نشد. دوباره امتحان کنید.");
      set("idle");
    }
  };

  const end = useCallback(() => {
    turnId.current++;
    abort.current?.abort();
    if (timer.current) clearTimeout(timer.current);
    engine.current?.dispose();
    engine.current = null;
    liveRaw.current = null;
    setPartial("");
    setGlad(false);
    set("idle");
  }, []);

  useEffect(() => end, [end]);

  const toggleMic = async () => {
    const e = engine.current;
    const next = !micOn;
    setMicOn(next);
    micOnRef.current = next;
    if (!e?.canListen) return;
    if (next) {
      await e.listen(listener());
      if (statusRef.current === "idle") set("listening");
    } else {
      e.stopListening();
      setPartial("");
    }
  };

  const submitTyped = (e: React.FormEvent) => {
    e.preventDefault();
    const text = typed.trim();
    if (!text || status === "idle" || status === "connecting") return;
    setTyped("");
    interrupt();
    void send(text);
  };

  const parsed = useMemo(() => parseBoard(boardRaw(board)), [board]);

  // Keep the newest step in view while it is being written.
  useEffect(() => {
    const el = boardBox.current;
    if (!el || !board.length) return;
    const follow = () => el.scrollTo({ top: el.scrollHeight, behavior: "smooth" });
    const timers = [80, 700, 1600].map((ms) => setTimeout(follow, ms));
    return () => timers.forEach(clearTimeout);
  }, [board, visual]);

  const live = status !== "idle";
  const fresh = !live && lines.length === 0;
  const mood: Mood =
    status === "idle"
      ? fresh
        ? "hello"
        : "idle"
      : status === "connecting"
        ? "thinking"
        : status === "speaking" && glad
          ? "happy"
          : status;
  const boardSide: BoardSide = upright ? "up" : "right";
  const visibleLines = lines.filter((l) => l.text || l.role === "student");

  const newest = visibleLines.at(-1);
  const sentence = newest?.role === "teacher" ? (newest.text.split(/(?<=[.!?؟…۔])\s+/).at(-1) ?? "") : "";
  const caption = partial
    ? { key: "partial", text: partial, student: true }
    : newest
      ? { key: `${visibleLines.length}-${sentence}`, text: sentence || newest.text, student: newest.role === "student" }
      : { key: "hello", text: live ? "سلام! یک لحظه…" : `سلام${studentName ? ` ${studentName}` : ""}! ${teacher.intro}`, student: false };

  return (
    <div className="lesson" style={{ "--teacher": teacher.color } as React.CSSProperties}>
      <div className="lesson-header">
        <Link href="/teachers" className="lesson-back" aria-label="برگشت به معلم‌ها">
          <ArrowRight className="size-5" />
        </Link>
        <div className="min-w-0 flex-1">
          <h1 className="truncate text-[16px] font-black">{teacher.name}</h1>
          <p className="lesson-status" aria-live="polite">
            {status === "connecting" || status === "thinking" ? (
              <LoaderCircle className="size-3.5 shrink-0 animate-spin" />
            ) : (
              <span className="lesson-dot" data-status={status} />
            )}
            <span className="truncate">
              {status === "listening" && !(micOn && engineInfo?.canListen) ? "سوال خود را بنویسید" : STATUS_TEXT[status]}
            </span>
          </p>
        </div>
        <CastButton />
        {engineInfo && (
          <span
            className="lesson-chip"
            title={engineInfo.kind === "server" ? "ElevenLabs" : engineInfo.kind === "azure" ? "صدای Azure" : "صدای خود مرورگر"}
          >
            {!engineInfo.canSpeak ? "بدون صدا" : engineInfo.kind === "browser" ? "صدای مرورگر" : "صدای طبیعی"}
          </span>
        )}
      </div>

      <div className="lesson-layout" data-typing={showKeyboard && live}>
        <div className="lesson-stage">
          {/* The board, or a 3D visual in its place */}
          <div className="lesson-board board-root not-prose">
            <div className="board-frame lesson-frame">
              {visual ? (
                <div className="lesson-visual">
                  <div className="lesson-visual-bar">
                    <span className="min-w-0 flex-1 truncate">{visualTitle(visual)}</span>
                    <button type="button" onClick={() => setVisual(null)}>
                      <Undo2 className="size-4" /> تخته
                    </button>
                  </div>
                  <VisualBody spec={visual} />
                </div>
              ) : (
                <div className="board-surface">
                  <div ref={boardBox} className="board-content lesson-board-content">
                    {parsed.title && (
                      <div className="mb-3 text-center">
                        <ChalkWrite dir="rtl" animate duration={writeDuration(parsed.title, 0.03)} className="board-title">
                          <ChalkText text={parsed.title} />
                        </ChalkWrite>
                      </div>
                    )}
                    <div className="flex flex-col gap-4">
                      {parsed.steps.map((step, i) => (
                        <StepView key={`${boardGen}-${i}`} step={step} animate />
                      ))}
                    </div>
                    {!parsed.title && parsed.steps.length === 0 && !live && (
                      <div className="lesson-topics">
                        <p>امروز چه یاد بگیریم؟</p>
                        {teacher.topics.map((t) => (
                          <button key={t} type="button" onClick={() => void start(t)}>
                            {t}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              )}
              <div className="lesson-tray" aria-hidden>
                <i />
                <i />
                <i />
              </div>
            </div>
          </div>

          <div className="lesson-teacher-spot">
            {cast && <TeacherAvatar who={cast} color={teacher.color} sign={teacher.sign} mood={mood} pointing={live && pointing} board={boardSide} />}
          </div>
        </div>

        {/* Like the captions of a film: only what is being said now, over the classroom. */}
        <div className="lesson-panel">
          {showAll && (
            <div ref={captions} className="lesson-captions" id="lesson-history">
              {visibleLines.map((l, i) => (
                <div key={i} className={cn("lesson-line", l.role === "student" ? "lesson-student" : "lesson-teacher")}>
                  {l.text}
                  {l.cut && <span className="lesson-cut"> — قطع شد</span>}
                </div>
              ))}
            </div>
          )}

          <div className="lesson-bar">
            <div className="lesson-now">
              {error ? (
                <p role="alert" className="lesson-error">
                  {error}
                </p>
              ) : (
                <p key={caption.key} className={cn("lesson-caption", caption.student && "lesson-caption-student")}>
                  {caption.text}
                </p>
              )}
              {!error && live && engineInfo && !(engineInfo.canSpeak && engineInfo.canListen) && (
                <p className="lesson-hint">
                  {engineInfo.canSpeak ? "این مرورگر صدای شما را نمی‌شنود؛ سوال را بنویسید." : "این مرورگر صدای فارسی ندارد. برای صدا: Microsoft Edge"}
                </p>
              )}
            </div>

            {showKeyboard && live && (
              <form onSubmit={submitTyped} className="lesson-type">
                <input
                  value={typed}
                  onChange={(e) => setTyped(e.target.value)}
                  placeholder="سوال شما…"
                  aria-label="سوال"
                  enterKeyHint="send"
                />
                <button type="submit" disabled={!typed.trim()} aria-label="فرستادن">
                  <Send className="size-4 -scale-x-100" />
                </button>
              </form>
            )}

            <div className="lesson-controls">
              {live ? (
                <>
                  {engineInfo?.canListen && (
                    <button
                      type="button"
                      onClick={toggleMic}
                      className={cn("lesson-btn", !micOn && "lesson-btn-off")}
                      aria-pressed={micOn}
                      aria-label={micOn ? "خاموش کردن میکروفون" : "روشن کردن میکروفون"}
                    >
                      {micOn ? <Mic className="size-5" /> : <MicOff className="size-5" />}
                    </button>
                  )}
                  <button type="button" onClick={end} className="lesson-end">
                    <PhoneOff className="size-5" /> پایان درس
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowKeyboard((s) => !s)}
                    className={cn("lesson-btn", showKeyboard && "lesson-btn-on")}
                    aria-pressed={showKeyboard}
                    aria-label="نوشتن سوال"
                  >
                    <Keyboard className="size-5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowAll((s) => !s)}
                    className={cn("lesson-btn", showAll && "lesson-btn-on")}
                    aria-expanded={showAll}
                    aria-controls="lesson-history"
                    aria-label="همه گفتگو"
                  >
                    <MessagesSquare className="size-5" />
                  </button>
                </>
              ) : (
                <button type="button" onClick={() => void start()} className="lesson-start">
                  <Mic className="size-5" /> {fresh ? "شروع درس" : "شروع دوباره"}
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
