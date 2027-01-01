"use client";

import { BRAND } from "@/lib/brand";
import { ArrowRight, Keyboard, LoaderCircle, Mic, MicOff, PhoneOff, Send, Undo2 } from "lucide-react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { parseBoard } from "@/lib/board/parse";
import { stepDuration, writeDuration } from "@/lib/board/timing";
import { useChatStore } from "@/lib/chat/store";
import { castById } from "@/lib/cast";
import { Caption } from "./Caption";
import { CastButton, useCast } from "./CastPicker";
import type { Teacher } from "@/lib/teachers";
import { createVoiceEngine, type Listener, type VoiceEngine } from "@/lib/voice/engines";
import { unlockAudio } from "@/lib/voice/server-engine";
import { boardRaw, rawItem, soundsLikeEcho, TeacherStream, type TeacherItem } from "@/lib/voice/stream";
import { cn } from "@/lib/utils";
import { parseVisual } from "@/lib/visuals/parse";
import { clearActs, onAct, takeActs } from "@/lib/visuals/acts";
import { applyChange } from "@/lib/visuals/change";
import { lessonTerms } from "@/lib/voice/terms";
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
type Line = { role: "student" | "teacher"; text: string };
type Turn = { role: "user" | "assistant"; text: string };

const STATUS_TEXT: Record<Status, string> = {
  idle: "یک موضوع را انتخاب کنید یا «شروع درس» را بزنید",
  connecting: "در حال وصل شدن…",
  listening: "گوش می‌دهم… صحبت کنید",
  thinking: "فکر می‌کنم…",
  speaking: "هر وقت خواستید، وسط حرفم صحبت کنید",
};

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
  /** The teacher paused, because the student seems to say something. */
  const [held, setHeld] = useState(false);
  const [board, setBoard] = useState<string[]>([]);
  // Bumped when the board is wiped, so new steps get fresh keys (and write themselves again).
  const [boardGen, setBoardGen] = useState(0);
  const [visual, setVisual] = useState<VisualSpec | null>(null);
  /** The teacher waits for the student to answer on the visual itself (a tap, a slider). */
  const [asking, setAsking] = useState(false);
  const [glad, setGlad] = useState(false);
  const [pointing, setPointing] = useState(false);
  const [micOn, setMicOn] = useState(true);
  const [engineInfo, setEngineInfo] = useState<{ kind: string; canListen: boolean; canSpeak: boolean } | null>(null);
  const [error, setError] = useState("");
  const [typed, setTyped] = useState("");
  const [showKeyboard, setShowKeyboard] = useState(false);
  /** Why the last sentence was not spoken. It never hides the caption, which the student needs then. */
  const [voiceError, setVoiceError] = useState("");

  const engine = useRef<VoiceEngine | null>(null);
  const history = useRef<Turn[]>([]);
  const turnId = useRef(0);
  const abort = useRef<AbortController | null>(null);
  /** What the teacher already said and showed in the answer that is running; null when none is. */
  const performed = useRef<string[] | null>(null);
  /** The last visual of the lesson: the teacher can change it, also when the board covers it. */
  const stage = useRef<VisualSpec | null>(null);
  const askTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  /** The teacher's sentences of the last moments, and when each one ended (0 = it is being spoken). */
  const spoken = useRef<{ text: string; until: number }[]>([]);
  /** When somebody last began to make a sound. */
  const soundAt = useRef(0);
  const statusRef = useRef<Status>("idle");
  const heard = useRef("");
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const interruptedRef = useRef(false);
  const topicRef = useRef("");
  /** The question that is not answered yet: if the student goes on talking, both parts are one question. */
  const open = useRef<{ text: string; acts: string; interrupted: boolean } | null>(null);
  const boardBox = useRef<HTMLDivElement>(null);
  const pointTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const upright = useUpright();

  const micOnRef = useRef(micOn);
  const set = (s: Status) => {
    statusRef.current = s;
    setStatus(s);
  };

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
    if (performed.current?.length === 0 && open.current) {
      // Not a word of an answer yet: the student was still asking.
      history.current.pop();
      setLines((l) => l.slice(0, -2));
      heard.current = open.current.text;
      performed.current = null;
      set("listening");
      return;
    }
    if (performed.current) {
      history.current.push({ role: "assistant", text: `${performed.current.join("\n")}\n[the student interrupted here]`.trim() });
      performed.current = null;
    }
    interruptedRef.current = true;
    set("listening");
  }, []);

  const send = useCallback(
    async (text: string, hidden = false) => {
      const id = ++turnId.current;
      if (askTimer.current) clearTimeout(askTimer.current);
      setAsking(false);
      const acts = [open.current?.acts, takeActs()].filter(Boolean).join(" ");
      const interrupted = interruptedRef.current || Boolean(open.current?.interrupted);
      open.current = hidden ? null : { text, acts, interrupted };
      const said = [interrupted ? "[interrupted]" : "", acts, text].filter(Boolean).join(" ");
      interruptedRef.current = false;
      history.current.push({ role: "user", text: said });
      if (!hidden) setLines((l) => [...l, { role: "student", text }]);
      setLines((l) => [...l, { role: "teacher", text: "" }]);
      setError("");
      set("thinking");

      const ctrl = new AbortController();
      abort.current = ctrl;
      const done: string[] = [];
      performed.current = done;
      let raw = "";
      const parser = new TeacherStream();
      let queue = Promise.resolve();

      const show = (spec: VisualSpec) => {
        stage.current = spec;
        setVisual(spec);
        setAsking(spec.cue?.ask ?? false);
        point(4);
      };
      /** Everything happens in the teacher's order: the map moves when its sentence is spoken. */
      const perform = async (item: TeacherItem) => {
        done.push(rawItem(item));
        open.current = null;
        if (item.do === "clear") {
          setBoard([]);
          setBoardGen((g) => g + 1);
          setVisual(null);
        } else if (item.do === "board") {
          setBoard((b) => [...b, item.json]);
          setVisual(null); // back to the board
          point(parseBoard(boardRaw([item.json])).steps.reduce((sum, step) => sum + stepDuration(step), 2));
        } else if (item.do === "show") {
          const spec = VISUAL_LANGS.includes(item.kind as VisualKind) ? parseVisual(item.kind as VisualKind, item.json) : null;
          if (spec) show(spec);
        } else if (item.do === "change") {
          const spec = stage.current && applyChange(stage.current, item.json);
          if (spec) show(spec);
          else if (stage.current) setVisual(stage.current); // nothing new, but it is what the teacher talks about
        } else {
          const sentence = { text: item.text, until: 0 };
          spoken.current = [...spoken.current.slice(-7), sentence];
          setLines((l) => {
            const last = l[l.length - 1];
            return last?.role === "teacher" ? [...l.slice(0, -1), { ...last, text: `${last.text} ${item.text}`.trim() }] : l;
          });
          set("speaking");
          setGlad(PRAISE.test(item.text));
          await engine.current?.speak(item.text);
          sentence.until = Date.now();
          if (turnId.current === id) setVoiceError(engine.current?.speakError?.() ?? "");
        }
      };
      const take = (items: TeacherItem[]) => {
        for (const item of items) {
          if (item.do === "say") engine.current?.prefetch?.(item.text); // prepare the voice while earlier sentences play
          queue = queue
            .then(() => engine.current?.released?.())
            .then(() => (turnId.current === id ? perform(item) : undefined));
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
          raw += chunk;
          take(parser.push(chunk));
        }
        take(parser.flush());
        await queue;
        if (turnId.current !== id) return; // interrupted: only what was really said is remembered
        history.current.push({ role: "assistant", text: raw });
        performed.current = null;
        open.current = null;
        set("listening"); // the lesson goes on until «پایان درس», also with the microphone off
        engine.current?.expect?.();
      } catch (err) {
        if (turnId.current !== id) return;
        console.error(err);
        performed.current = null;
        open.current = null;
        setError((err as { userMessage?: string }).userMessage ?? "جواب نرسید. انترنت را بررسی کنید و دوباره بگویید.");
        set("listening"); // the lesson goes on until «پایان درس», also with the microphone off
      }
    },
    [teacher.id, point],
  );

  // The teacher asked to find or set something on the visual: doing it is the answer.
  useEffect(() => {
    if (!asking) return;
    return onAct(() => {
      if (askTimer.current) clearTimeout(askTimer.current);
      askTimer.current = setTimeout(() => {
        if (statusRef.current === "listening" && !heard.current) void send("[this is the student's answer to your question]", true);
      }, 1500);
    });
  }, [asking, send]);

  /** Sends what was heard, when the student is really done. */
  const sendSoon = useCallback(() => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      const said = heard.current;
      heard.current = "";
      if (said) void send(said);
    }, engine.current?.turnPause() ?? 900);
  }, [send]);

  /** The teacher's own voice, back through the microphone: only what was said since the sound began can be an echo. */
  const isEcho = useCallback((text: string, unfinished = false) => {
    const all = spoken.current;
    const since = Math.min(soundAt.current || Infinity, Date.now()) - 700;
    const during = all.filter((s, i) => i === all.length - 1 || !s.until || s.until > since);
    return soundsLikeEcho(text, during.map((s) => s.text).join(" "), unfinished);
  }, []);

  /** What the student said, once they pause. */
  const heardFinal = useCallback(
    (text: string, overlap?: boolean) => {
      setPartial("");
      setHeld(false);
      const busy = statusRef.current === "speaking" || statusRef.current === "thinking";
      const own = (busy || overlap) && isEcho(text); // the teacher's own voice
      if (text && !own) {
        if (busy) interrupt();
        heard.current = `${heard.current} ${text}`.trim();
      }
      engine.current?.hush?.("off"); // only a noise: the teacher goes on
      if (heard.current) sendSoon();
    },
    [interrupt, isEcho, sendSoon],
  );

  const heardPartial = useCallback(
    (text: string, overlap?: boolean) => {
      const busy = statusRef.current === "speaking" || statusRef.current === "thinking";
      // One short word may be a mistake: wait for the whole sentence before stopping the teacher.
      if ((busy || overlap) && (text.trim().length < 6 || isEcho(text, true))) return;
      if (busy) {
        // The teacher pauses at once; the answer is dropped only when the whole sentence is real.
        if (engine.current?.hush) {
          engine.current.hush("hold");
          setHeld(true);
        } else interrupt();
      }
      setPartial(`${heard.current} ${text}`.trim());
      if (timer.current && text.trim()) clearTimeout(timer.current); // still talking
    },
    [interrupt, isEcho],
  );

  /** Somebody makes a sound: the teacher speaks softly until it is clear whether these are words. */
  const heardStart = useCallback(() => {
    soundAt.current = Date.now();
    engine.current?.hush?.("soft");
    if (timer.current) clearTimeout(timer.current);
  }, []);

  const listener = (): Listener => ({
    onSpeechStart: heardStart,
    onPartial: heardPartial,
    onFinal: heardFinal,
    onError: (m, blocked) => {
      setError(m);
      if (blocked) {
        setMicOn(false);
        micOnRef.current = false;
      }
      setShowKeyboard(true);
    },
  });

  const start = async (topic?: string) => {
    if (statusRef.current !== "idle") return;
    unlockAudio(); // must happen inside the tap, before anything async (iPhones)
    setError("");
    setVoiceError("");
    setBoard([]);
    setVisual(null);
    stage.current = null;
    clearActs();
    setLines([]);
    history.current = [];
    setMicOn(true); // every lesson starts with the microphone on
    micOnRef.current = true;
    topicRef.current = topic ?? "";
    spoken.current = [];
    open.current = null;
    set("connecting");
    const opening = ++turnId.current;
    try {
      const e = await createVoiceEngine({
        man: () => man.current,
        terms: () => lessonTerms(teacher.id, topicRef.current, stage.current),
      });
      if (turnId.current !== opening) {
        e.dispose();
        return;
      }
      engine.current = e;
      setEngineInfo({ kind: e.kind, canListen: e.canListen, canSpeak: e.canSpeak });
      if (!e.canListen) setShowKeyboard(true);
      if (e.canListen) await e.listen(listener());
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
    performed.current = null;
    if (askTimer.current) clearTimeout(askTimer.current);
    setAsking(false);
    setPartial("");
    setHeld(false);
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
    } else {
      e.stopListening();
      e.hush?.("off");
      setPartial("");
      setHeld(false);
    }
  };

  const submitTyped = (e: React.FormEvent) => {
    e.preventDefault();
    const text = typed.trim();
    if (!text || status === "idle" || status === "connecting") return;
    setTyped("");
    interrupt();
    const before = heard.current; // said just before, and not answered yet
    heard.current = "";
    void send(`${before} ${text}`.trim());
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
        : held
          ? "listening"
          : status === "speaking" && glad
            ? "happy"
            : status;
  const boardSide: BoardSide = upright ? "up" : "right";
  const visibleLines = lines.filter((l) => l.text || l.role === "student");

  const newest = visibleLines.at(-1);
  const sentence = newest?.role === "teacher" ? (newest.text.split(/(?<=[.!?؟…۔])\s+/).at(-1) ?? "") : "";
  const caption: { key: string; text: string; tone: "teacher" | "student" | "error"; loop?: boolean } = error
    ? { key: error, text: error, tone: "error", loop: true }
    : partial
      ? { key: "partial", text: partial, tone: "student" }
      : newest
        ? { key: `${visibleLines.length}-${sentence}`, text: sentence || newest.text, tone: newest.role }
        : { key: "hello", text: live ? "سلام! یک لحظه…" : `سلام${studentName ? ` ${studentName}` : ""}! ${teacher.intro}`, tone: "teacher", loop: true };

  return (
    <div className="lesson" style={{ "--teacher": teacher.color } as React.CSSProperties}>
      <div className="lesson-header">
        <Link href="/teachers" className="lesson-back" aria-label="برگشت به معلم‌ها">
          <ArrowRight className="size-5" />
        </Link>
        <div className="min-w-0 flex-1">
          <h1 className="truncate text-[16px] font-black">{teacher.name}</h1>
          <p className="lesson-status" aria-live="polite">
            {!held && (status === "connecting" || status === "thinking") ? (
              <LoaderCircle className="size-3.5 shrink-0 animate-spin" />
            ) : (
              <span className="lesson-dot" data-status={held ? "listening" : status} />
            )}
            <span className="truncate">
              {status === "listening" && !(micOn && engineInfo?.canListen) ? "سوال خود را بنویسید" : STATUS_TEXT[held ? "listening" : status]}
            </span>
          </p>
        </div>
        <CastButton />
        {voiceError ? (
          <button type="button" className="lesson-chip lesson-chip-bad" title={voiceError} onClick={() => setError(voiceError)}>
            صدا قطع شد
          </button>
        ) : (
          engineInfo && (
          <span
            className="lesson-chip"
            title={!engineInfo.canSpeak ? "این مرورگر صدای فارسی ندارد. برای صدا: Microsoft Edge" : engineInfo.kind === "server" ? "ElevenLabs" : engineInfo.kind === "azure" ? "صدای Azure" : "صدای خود مرورگر"}
          >
            {!engineInfo.canSpeak ? "بدون صدا" : engineInfo.kind === "browser" ? "صدای مرورگر" : "صدای طبیعی"}
          </span>
          )
        )}
      </div>

      <div className="lesson-layout">
        <div className="lesson-stage">
          {/* The board, or a 3D visual in its place */}
          <div className="lesson-board board-root not-prose">
            <div className="board-frame lesson-frame">
              {visual ? (
                <div className="lesson-visual">
                  <div className="lesson-visual-bar">
                    <span className="min-w-0 flex-1 truncate">{visualTitle(visual)}</span>
                    {asking && status === "listening" && <span className="lesson-ask">جواب را همین‌جا نشان بده</span>}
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
          <div className="lesson-bar" data-typing={showKeyboard && live}>
            <Caption key={caption.key} text={caption.text} tone={caption.tone} loop={caption.loop} />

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
                  <button type="button" onClick={end} className="lesson-end" aria-label="پایان درس">
                    <PhoneOff className="size-5" /> <span>پایان درس</span>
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
