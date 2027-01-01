import { z } from "zod";
import { friendlyError, getAnthropic, hasApiKey, isMockMode } from "@/lib/server/anthropic";
import { recordUsage } from "@/lib/server/budget";
import { currentUser, takeQuestion } from "@/lib/server/quota";
import { voiceModel, voiceRequest, type VoiceMessage } from "@/lib/server/voice-ai";
import { teacherById, type Teacher } from "@/lib/teachers";

/**
 * One turn of a voice lesson. Streams plain text: spoken Dari sentences and
 * `@board {json}` / `@clear` lines (see lib/prompts/voice-teacher.ts). The model
 * is chosen in lib/server/voice-ai.ts.
 */

export const maxDuration = 60;

const BodySchema = z.object({
  teacher: z.string().max(20),
  messages: z
    .array(z.object({ role: z.enum(["user", "assistant"]), text: z.string().max(12_000) }))
    .min(1)
    .max(60),
});

/** Spoken when a safety check stopped the answer before its first word. */
const REFUSED = "در این مورد کمک کرده نمی‌توانم. بیا درباره یک موضوع درسی دیگر صحبت کنیم.";

const MOCK_TURNS = [
  `سلام! خوش آمدی به درس ریاضی.
امروز چه می‌خواهی یاد بگیری؟ معادله درجه دوم یا کسرها؟`,
  `@clear
@board {"title": "حل معادله درجه دوم"}
@board {"math": "x^2 - 5x + 6 = 0", "note": "معادله داده شده"}
خوب، این معادله را روی تخته نوشتم.
ما دو عدد می‌خواهیم که ضرب‌شان شش و جمع‌شان منفی پنج شود. می‌توانی آن دو عدد را پیدا کنی؟`,
  `@board {"math": "(x - 2)(x - 3) = 0", "note": "تجزیه"}
آفرین! منفی دو و منفی سه.
پس معادله را این طور می‌نویسیم. حالا هر قوس را مساوی صفر بگذار.`,
  `@board {"answer": "x = 2 \\\\quad \\\\text{or} \\\\quad x = 3"}
عالی! جواب‌ها دو و سه هستند. سوال دیگری داری؟`,
  `خوب، حالا استوانه را ببین.
@show sim {"type": "cylinder", "title": "حجم و سطح استوانه", "params": {"r": 3, "h": 7}}
این استوانه سه سانتی شعاع و هفت سانتی ارتفاع دارد.
@change {"params": {"h": 10}}
اگر بلندتر شود، حجمش هم بیشتر می‌شود.
@change {"params": {"unfold": 100}}
حالا آن را باز می‌کنیم: دو دایره و یک مستطیل.
@change {"point": ["side"]}
این مستطیل، سطح جانبی استوانه است.`,
];

/** More demo turns, with the newest visuals of a teacher. */
const MOCK_MORE: Partial<Record<Teacher["id"], string>> = {
  physics: `خوب، حالا به فضا می‌رویم.
@show sim {"type": "solar", "title": "نظام شمسی"}
هشت سیاره دور آفتاب می‌چرخند.
@change {"point": ["saturn"]}
این زحل است، با حلقه‌های یخ و سنگ.`,
  biology: `خوب، حالا داخل یک حجره را ببین.
@show sim {"type": "cell", "title": "حجره"}
این یک حجره حیوانی است.
@change {"point": ["nucleus"]}
هسته، مرکز فرمان حجره است.
@change {"params": {"plant": 1}, "point": ["chloroplast"]}
حجره نباتی کلوروپلاست سبز هم دارد.`,
  geography: `خوب، حالا زیر زمین را ببین.
@show sim {"type": "earthquake", "title": "زلزله", "params": {"magnitude": 5}}
زلزله از شکستن سنگ‌ها در عمق زمین می‌آید.
@change {"point": ["focus"]}
این نقطه، محراق زلزله است.
@change {"params": {"magnitude": 7.5}, "point": []}
با بزرگی هفت و نیم، خانه‌ها می‌شکنند.`,
};

/** Demo turns for the other teachers: a visual (if the teacher has one), then the board. */
const MOCK_SHOW: Record<string, string> = {
  globe: `@show globe {"title": "افغانستان و همسایه‌ها", "focus": {"lat": 34, "lon": 66}, "zoom": 3, "highlight": ["Afghanistan", "Iran", "Pakistan"], "markers": [{"lat": 34.53, "lon": 69.17, "label": "کابل"}]}`,
  molecule: `@show molecule {"preset": "water", "title": "مالیکول آب"}`,
  sim: `@show sim {"type": "projectile", "title": "پرتاب توپ", "params": {"v0": 20, "angle": 45}}`,
  anatomy: `@show anatomy {"title": "قلب", "system": "circulatory", "highlight": ["heart"]}`,
};

const MOCK_HISTORY = [
  `@show globe {"title": "امپراتوری درانی", "empires": ["durrani"], "year": 1762}\nسلام! این نقشه، امپراتوری درانی در زمان احمد شاه بابا است.\nپایتخت آن کندهار بود. می‌خواهی ببینی بعد از او چه شد؟`,
  `@change {"year": 1747}
در سال ۱۷۴۷ احمد شاه در کندهار پادشاه شد.
@change {"year": 1761, "add": {"markers": [{"lat": 29.39, "lon": 76.97, "label": "پانی‌پت"}]}}
در سال ۱۷۶۱ در جنگ پانی‌پت پیروز شد.
@change {"add": {"arrows": [{"points": [[31.61, 65.71], [34.53, 69.17]], "label": "پایتخت نو"}]}}
پسرش تیمور شاه پایتخت را به کابل آورد.
@change {"year": 1793, "remove": ["پانی‌پت"]}
این هم سرحدها در سال مرگ تیمور شاه است.`,
  `@change {"focus": {"lat": 34, "lon": 66}, "zoom": 4, "view": "map", "provinces": true, "ask": true}
حالا ولایت هرات را روی نقشه نشان بده.`,
  `آفرین، درست است! هرات در غرب افغانستان است.`,
];

/** Demo changes for the other visuals, after their first turn. */
const MOCK_CHANGE: Record<string, string> = {
  sim: `@change {"params": {"angle": 70}}\nببین، با زاویه هفتاد درجه توپ بالاتر می‌رود.\n@change {"params": {"angle": 30}, "restart": true}\nو با سی درجه پایین‌تر می‌رود.\n@change {"play": false, "ask": true}\nزاویه‌ای را پیدا کن که توپ از همه دورتر برود.`,
  molecule: `@change {"point": ["O"]}\nاین اتوم سرخ، آکسیجن است.\n@change {"preset": "methane", "title": "مالیکول میتان", "point": ["C"]}\nو این مالیکول میتان است، با کاربن در وسط.`,
  anatomy: `@change {"alive": true}\nببین، قلب چگونه می‌تپد.\n@change {"system": "respiratory", "highlight": ["lungs"]}\nخون برای گرفتن آکسیجن به شش‌ها می‌رود.`,
};

function mockTurns(teacher: Teacher): string[] {
  if (teacher.id === "history") return MOCK_HISTORY;
  if (teacher.id === "math") return MOCK_TURNS;
  const show = teacher.visuals[0] ? `${MOCK_SHOW[teacher.visuals[0]]}\nببین، این را برایت آوردم. آن را بچرخان و بگو چه می‌بینی؟` : "";
  return [
    `سلام! خوش آمدی به درس ${teacher.subject}.\nامروز درباره «${teacher.topics[0]}» یاد بگیریم؟`,
    ...(show ? [show] : []),
    ...(MOCK_CHANGE[teacher.visuals[0]] ? [MOCK_CHANGE[teacher.visuals[0]]] : []),
    ...(MOCK_MORE[teacher.id] ? [MOCK_MORE[teacher.id]!] : []),
    `@clear\n@board {"title": "${teacher.topics[0]}"}\n@board {"text": "این یک درس نمایشی است."}\nخوب، عنوان درس را روی تخته نوشتم. سوالی داری؟`,
  ];
}

function mockStream(teacher: Teacher, turn: number): Response {
  const turns = mockTurns(teacher);
  const text = turns[Math.min(turn, turns.length - 1)];
  const encoder = new TextEncoder();
  const stream = new ReadableStream({
    async start(controller) {
      for (const piece of text.match(/[\s\S]{1,6}/g) ?? []) {
        controller.enqueue(encoder.encode(piece));
        await new Promise((r) => setTimeout(r, 25));
      }
      controller.close();
    },
  });
  return new Response(stream, { headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" } });
}

export async function POST(req: Request) {
  const parsed = BodySchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: "invalid_input" }, { status: 400 });
  const teacher = teacherById(parsed.data.teacher);
  if (!teacher) return Response.json({ error: "unknown_teacher" }, { status: 404 });

  const turns = parsed.data.messages.slice(-30);
  if (isMockMode() || !hasApiKey()) return mockStream(teacher, turns.filter((m) => m.role === "assistant").length);

  // The API needs the conversation to start with the student and alternate.
  const messages: VoiceMessage[] = [];
  for (const m of turns) {
    const text = m.text.trim() || "…";
    const last = messages[messages.length - 1];
    if (last && last.role === m.role) last.content += `\n${text}`;
    else if (messages.length || m.role === "user") messages.push({ role: m.role, content: text });
  }
  if (!messages.length || messages[messages.length - 1].role !== "user") {
    return Response.json({ error: "invalid_input" }, { status: 400 });
  }
  const refused = await takeQuestion(await currentUser(req), "voice");
  if (refused) return refused;

  const response = getAnthropic().beta.messages.stream(voiceRequest(voiceModel(), teacher, messages), { signal: req.signal });
  // A problem before the first word (key, credit, too busy) is shown on the screen, not read aloud.
  const events = response[Symbol.asyncIterator]();
  let first: Awaited<ReturnType<typeof events.next>>;
  try {
    first = await events.next();
  } catch (err) {
    if (req.signal.aborted) return new Response(null, { status: 499 });
    console.error("[teacher] failed", err);
    return Response.json({ error: "ai_failed", message: friendlyError(err) }, { status: 502 });
  }

  const encoder = new TextEncoder();
  const stream = new ReadableStream({
    async start(controller) {
      let spoke = false;
      try {
        for (let next = first; !next.done; next = await events.next()) {
          const event = next.value;
          if (event.type === "content_block_delta" && event.delta.type === "text_delta") {
            spoke = true;
            controller.enqueue(encoder.encode(event.delta.text));
          }
        }
        const final = await response.finalMessage();
        if (!spoke && final.stop_reason === "refusal") controller.enqueue(encoder.encode(REFUSED));
        await recordUsage("voice", final.model, final.usage);
      } catch (err) {
        if (!req.signal.aborted) {
          console.error("[teacher] failed", err);
          controller.enqueue(encoder.encode(`\n${friendlyError(err)}\n`));
        }
      } finally {
        try {
          controller.close();
        } catch {
          // already closed (the student interrupted)
        }
      }
    },
  });
  return new Response(stream, { headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" } });
}
