import { describe, expect, it } from "vitest";
import { canUseLibrary, checkLogin, sessionFor, userFromSession } from "@/lib/auth";
import { parseBoard } from "@/lib/board/parse";
import { voiceTeacherPrompt } from "@/lib/prompts/voice-teacher";
import { TEACHERS, teacherById } from "@/lib/teachers";
import { parseVisual } from "@/lib/visuals/parse";
import type { VisualKind } from "@/lib/visuals/types";
import { levelsOf, mouth, readingTime } from "@/lib/voice/mouth";
import { boardRaw, rawItem, soundsLikeEcho, speakable, TeacherStream, type TeacherItem } from "@/lib/voice/stream";

/** Feeds text in small random-ish pieces, like a network stream. */
function run(text: string, size = 5) {
  const s = new TeacherStream();
  const speech: string[] = [];
  const board: string[] = [];
  let clears = 0;
  const items: TeacherItem[] = [];
  const take = (some: TeacherItem[]) => {
    items.push(...some);
    for (const c of some) {
      if (c.do === "clear") {
        clears++;
        board.length = 0;
      }
      if (c.do === "say") speech.push(c.text);
      if (c.do === "board") board.push(c.json);
    }
  };
  for (let i = 0; i < text.length; i += size) take(s.push(text.slice(i, i + size)));
  take(s.flush());
  return { speech, board, clears, items };
}

describe("voice teacher stream", () => {
  it("separates spoken sentences from board lines", () => {
    const r = run(
      `@clear\n@board {"title": "حل معادله"}\n@board {"math": "x^2 - 5x + 6 = 0"}\nخوب، این معادله را نوشتم. دو عدد پیدا کن که ضرب‌شان شش شود؟ آفرین`,
    );
    expect(r.clears).toBe(1);
    expect(r.board).toEqual(['{"title": "حل معادله"}', '{"math": "x^2 - 5x + 6 = 0"}']);
    expect(r.speech).toEqual(["خوب، این معادله را نوشتم.", "دو عدد پیدا کن که ضرب‌شان شش شود؟", "آفرین"]);
    expect(parseBoard(boardRaw(r.board)).steps).toHaveLength(1);
  });

  it("speaks a finished sentence before the line is complete", () => {
    const s = new TeacherStream();
    expect(s.push("سلام! امروز ")).toEqual([{ do: "say", text: "سلام!" }]);
    expect(s.push("چه یاد بگیریم")).toEqual([]);
    expect(s.flush()).toEqual([{ do: "say", text: "امروز چه یاد بگیریم" }]);
  });

  it("waits for a whole board line, even when it arrives in pieces", () => {
    const s = new TeacherStream();
    expect(s.push("@bo")).toEqual([]);
    expect(s.push('ard {"math": "1+1=2"}')).toEqual([]);
    expect(s.push("\nبله.")[0]).toEqual({ do: "board", json: '{"math": "1+1=2"}' });
  });

  it("never reads Markdown, LaTeX or emoji aloud", () => {
    expect(speakable("**آفرین!** جواب $x=2$ است 🎉")).toBe("آفرین! جواب است");
  });

  it("recognises the teacher's own voice coming back through the microphone", () => {
    expect(soundsLikeEcho("این معادله را نوشتم", "خوب، این معادله را روی تخته نوشتم.")).toBe(true);
    expect(soundsLikeEcho("ببخشید یک سوال دارم", "خوب، این معادله را روی تخته نوشتم.")).toBe(false);
    // Still arriving: the last word is cut off.
    expect(soundsLikeEcho("قانون د", "قانون دوم نیوتن را با مثال توضیح بده.", true)).toBe(true);
    // A little misheard.
    expect(soundsLikeEcho("هندوکوش بلندترن کوه", "هندوکش بلندترین کوه افغانستان است.")).toBe(true);
    expect(soundsLikeEcho("نه من نفهمیدم", "هندوکش بلندترین کوه افغانستان است.")).toBe(false);
  });
});

describe("login", () => {
  const env = { AUTH_SECRET: "test-secret", STUDENT_PASSWORD: "stu-pass" };
  const owner = { ...env, ADMIN_PASSWORD: "own-pass" };

  it("everyone is a student, without a limit by default and without the library", () => {
    const student = checkLogin(" Student ", "stu-pass", env);
    expect(student).toMatchObject({ username: "student", dailyLimit: null });
    expect(checkLogin("student", "stu-pass", { ...env, STUDENT_DAILY_LIMIT: "20" })?.dailyLimit).toBe(20);
    expect(canUseLibrary(student)).toBe(false);
    expect(checkLogin("student", "wrong", env)).toBeNull();
    expect(checkLogin("teacher", "12345678", env)).toBeNull();
    expect(canUseLibrary(null)).toBe(false);
  });

  it("the site's owner can log in only when ADMIN_PASSWORD is set", () => {
    expect(checkLogin("admin", "Yasin2025@", env)).toBeNull();
    expect(checkLogin("admin", "", env)).toBeNull();
    expect(canUseLibrary(checkLogin("admin", "own-pass", owner))).toBe(true);
  });

  it("students who share the login each get their own session", async () => {
    const one = await userFromSession(await sessionFor("student", env), env);
    const two = await userFromSession(await sessionFor("student", env), env);
    expect(one?.username).toBe("student");
    expect(one?.id).not.toBe(two?.id);
  });

  it("a session cannot be forged or changed", async () => {
    const cookie = await sessionFor("student", owner);
    expect(await userFromSession(cookie.replace(/^student/, "admin"), owner)).toBeNull();
    expect(await userFromSession(cookie.replace(/~./, "~x"), owner)).toBeNull();
    for (const bad of ["student.forged", "student~1.forged", undefined]) expect(await userFromSession(bad, owner)).toBeNull();
    expect(await userFromSession(cookie, { ...owner, AUTH_SECRET: "another" })).toBeNull();
    expect(await userFromSession(cookie, { ...owner, STUDENT_PASSWORD: "new" })).toBeNull();
  });
});

describe("board lines in the forms models really write", () => {
  it("accepts fenced blocks, bare JSON, a colon and list marks", () => {
    const r = run(
      [
        "خوب، بیایید حل کنیم.",
        "```board",
        '{"title": "معادله"}',
        '{"math": "x + 2 = 5"}',
        "```",
        '- @board: {"math": "x = 3"}',
        '{"answer": "x = 3"}',
        '`@board {"text": "تمام"}`',
        "@board",
        '{"step": "قدم دوم"}',
        "آفرین!",
      ].join("\n"),
    );
    expect(r.board).toEqual([
      '{"title": "معادله"}',
      '{"math": "x + 2 = 5"}',
      '{"math": "x = 3"}',
      '{"answer": "x = 3"}',
      '{"text": "تمام"}',
      '{"step": "قدم دوم"}',
    ]);
    expect(r.speech).toEqual(["خوب، بیایید حل کنیم.", "آفرین!"]);
  });

  it("puts spoken-only math on the board", () => {
    const r = run("جواب $x = 2$ است. و $y=3$ هم.");
    expect(r.board).toEqual(['{"math":"x = 2"}', '{"math":"y=3"}']);
    expect(r.speech).toEqual(["جواب است.", "و هم."]);
  });

  it("does not repeat math the teacher already wrote", () => {
    const r = run('@board {"math": "x=2"}\nجواب $x=2$ است.');
    expect(r.board).toEqual(['{"math": "x=2"}']);
  });
});

describe("3D visuals in a lesson", () => {
  it("understands an experiment named in place of \"sim\", and never speaks a broken order", () => {
    const { items } = run('@show watercycle\n@show watercycle {"params": {"heat": 30}}\n@show moon {}\nببین.');
    expect(items).toEqual([
      { do: "show", kind: "sim", json: '{"type": "watercycle", "params": {"heat": 30}}' },
      { do: "show", kind: "sim", json: '{"type": "moon"}' },
      { do: "say", text: "ببین." },
    ]);
  });

  it("reads an @show line, never speaks it, and works when it arrives in pieces", () => {
    const text = `@show globe {"title": "افغانستان", "focus": {"lat": 34, "lon": 66}, "zoom": 3}\nکابل را پیدا کن.\n`;
    const { items, speech } = run(text, 7);
    expect(speech).toEqual(["کابل را پیدا کن."]);
    const show = items[0];
    if (show.do !== "show") throw new Error("no visual");
    expect(show.kind).toBe("globe");
    expect(parseVisual("globe", show.json)).toMatchObject({ kind: "globe", title: "افغانستان", zoom: 3 });
  });

  it("keeps the order of changes and sentences, also when JSON is spread over lines", () => {
    const { items } = run('@show globe {"title": "x",\n "empires": ["durrani"],\n "year": 1747}\nآغاز کار.\n@change {"year": 1762}\nبزرگ شد.\n```\n@change {"year": 1793}\n```\n@change nothing\n@jump {"a": 1}\nپایان.');
    expect(items.map((i) => i.do)).toEqual(["show", "say", "change", "say", "change", "say"]);
    expect(items.map(rawItem)[2]).toBe('@change {"year": 1762}');
  });

  it("every example in the teachers' instructions is a visual the app can open", () => {
    for (const teacher of TEACHERS.filter((t) => t.ready)) {
      const examples = [...voiceTeacherPrompt(teacher).matchAll(/^\s*@show (\w+) (\{.*?\})(?: {3}\(|$)/gm)];
      expect([...new Set(examples.map((e) => e[1]))]).toEqual(teacher.visuals);
      for (const [, kind, json] of examples) expect(parseVisual(kind as VisualKind, json), kind).not.toBeNull();
    }
  });

  it("only ready teachers can be opened, and each has topics to start with", () => {
    expect(teacherById("cheragh")?.topics.length).toBe(3);
    expect(teacherById("pashto")).toBeNull();
    expect(new Set(TEACHERS.map((t) => t.id)).size).toBe(TEACHERS.length);
    for (const t of TEACHERS.filter((x) => x.ready)) expect(t.topics).toHaveLength(3);
  });
});

describe("the 3D teacher's mouth", () => {
  it("is closed when silent, and opens more for vowels than between words", () => {
    mouth.stop();
    expect(mouth.level()).toBe(0);
    mouth.followText("ااااا     ");
    const start = performance.now();
    expect(mouth.level(start + 100)).toBeGreaterThan(0.4);
    expect(mouth.level(start + 68 * 7)).toBeLessThan(0.1);
    mouth.stop();
    expect(mouth.level()).toBe(0);
  });

  it("follows the loudness of a real recording", () => {
    const rate = 1000;
    const sound = Float32Array.from({ length: 1000 }, (_, i) => (i < 500 ? 0 : 0.5 * Math.sin(i)));
    const levels = levelsOf(sound, rate);
    expect(levels[3]).toBe(0);
    expect(levels.at(-3)).toBeGreaterThan(0.8);
    let time = 0;
    mouth.followSound(levels, () => time);
    expect(mouth.level()).toBe(0);
    time = 0.8;
    expect(mouth.level()).toBeGreaterThan(0.8);
    mouth.stop();
  });

  it("gives longer sentences more time to read", () => {
    expect(readingTime("سلام")).toBeLessThan(readingTime("سلام! امروز درباره معادله درجه دوم یاد می‌گیریم."));
    expect(readingTime("ا".repeat(2000))).toBe(9000);
  });
});
