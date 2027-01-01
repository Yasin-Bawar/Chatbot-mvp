import { getAnthropic } from "@/lib/server/anthropic";
import { voiceRequest, type VoiceMessage } from "@/lib/server/voice-ai";
import { teacherById } from "@/lib/teachers";

/** TEMPORARY: measures candidate AI and voice models on the real server. Removed when the choice is made. */
export const maxDuration = 60;
const AI: Record<string, object> = {
  "claude-sonnet-5-6": {},
  "claude-sonnet-5-5": { thinking: { type: "between_tools" } },
  "claude-haiku-5-5": {},
};
const VOICES = ["eleven_v3", "eleven_v4", "eleven_v4_turbo", "eleven_v3_conversational", "eleven_flash_v2_5"];
const QUICK =
  "\n\nUse zero thinking. Go on instinct and reply immediately. Even one line of thinking is too slow. The one exception is arithmetic that takes several steps: always work that out in your thinking, using only numbers. Your reply should still be complete.";

export async function POST(req: Request) {
  const b = (await req.json()) as { ai?: string; quick?: boolean; teacher?: string; messages?: VoiceMessage[]; voice?: string; text?: string; man?: boolean; lang?: string; whole?: boolean };
  const t0 = Date.now();
  if (b.ai && b.ai in AI) {
    const p = voiceRequest(b.ai, teacherById(b.teacher ?? "history")!, (b.messages ?? []).slice(0, 12));
    if (b.quick && Array.isArray(p.system)) p.system[0].text += QUICK;
    const s = getAnthropic().beta.messages.stream({ ...p, ...AI[b.ai] } as typeof p, { signal: req.signal });
    let first = 0;
    let sentence = 0;
    let text = "";
    try {
      for await (const e of s) {
        if (e.type !== "content_block_delta" || e.delta.type !== "text_delta") continue;
        first ||= Date.now() - t0;
        text += e.delta.text;
        if (!sentence && /(^|\n)[^@\n{][^\n]*[.!?؟](\s|$)/.test(text)) sentence = Date.now() - t0;
      }
      const f = await s.finalMessage();
      return Response.json({ first, sentence, all: Date.now() - t0, model: f.model, stop: f.stop_reason, usage: f.usage, text });
    } catch (e) {
      return Response.json({ error: (e as Error).message.slice(0, 400) }, { status: 502 });
    }
  }
  if (b.voice && VOICES.includes(b.voice) && b.text) {
    const id = b.man ? "JBFqnCBsd6RMkjVDRZzb" : "EXAVITQu4vr4xnSDxMaL";
    const r = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${id}${b.whole ? "" : "/stream"}?output_format=mp3_44100_64`, {
      method: "POST",
      headers: { "xi-api-key": process.env.ELEVENLABS_API_KEY!.trim(), "Content-Type": "application/json" },
      body: JSON.stringify({ text: b.text.slice(0, 200), model_id: b.voice, ...(b.lang ? { language_code: b.lang } : {}) }),
    });
    if (!r.ok || !r.body) return Response.json({ error: (await r.text()).slice(0, 400), status: r.status }, { status: 502 });
    const parts: Uint8Array[] = [];
    let first = 0;
    for await (const c of r.body as unknown as AsyncIterable<Uint8Array>) {
      first ||= Date.now() - t0;
      parts.push(c);
    }
    return Response.json({ first, all: Date.now() - t0, mp3: Buffer.concat(parts).toString("base64") });
  }
  return Response.json({ error: "invalid_input" }, { status: 400 });
}
