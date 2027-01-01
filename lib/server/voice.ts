/**
 * Server-side voice for the teachers. Keys stay on the server; the browser only
 * calls /api/speech/tts and /api/speech/stt.
 *
 * - Speaking: ElevenLabs (ELEVENLABS_API_KEY). Its v3 model speaks Persian.
 * - Listening: Groq Whisper (GROQ_API_KEY: free tier, fast, cheap), or
 *   ElevenLabs Scribe with the same ElevenLabs key.
 */

const ELEVEN = "https://api.elevenlabs.io/v1";
const GROQ = "https://api.groq.com/openai/v1";

const env = (name: string) => process.env[name]?.trim() || "";

export function voiceConfig() {
  const eleven = Boolean(env("ELEVENLABS_API_KEY"));
  const groq = Boolean(env("GROQ_API_KEY"));
  return {
    speak: eleven ? ("elevenlabs" as const) : null,
    // VOICE_LISTEN=browser: let the browser listen (Chrome/Edge, free), even with an ElevenLabs key.
    listen: env("VOICE_LISTEN") === "browser" ? null : groq ? ("groq" as const) : eleven ? ("elevenlabs" as const) : null,
  };
}

export class VoiceError extends Error {
  constructor(
    message: string,
    readonly status = 502,
  ) {
    super(message);
  }
}

/** ElevenLabs/Groq error body → a short readable reason (no secrets in it). */
function reason(status: number, body: string): string {
  let msg = body;
  try {
    const j = JSON.parse(body) as {
      detail?: { message?: string; status?: string } | string;
      error?: { message?: string } | string;
    };
    const d = j.detail ?? j.error;
    msg = typeof d === "string" ? d : (d?.message ?? (d as { status?: string } | undefined)?.status ?? body);
  } catch {
    // not JSON
  }
  return `${status}: ${String(msg).replace(/\s+/g, " ").slice(0, 180)}`;
}

const WAITS_MS = [400, 700, 1100, 1600, 2200];

/**
 * Calls the voice service, and waits for a free place when too many voices are
 * being made at once (the smaller ElevenLabs plans allow only a few).
 */
async function whenFree(url: string, init: RequestInit): Promise<Response> {
  for (let i = 0; ; i++) {
    const res = await fetch(url, init);
    if (res.status !== 429 || i === WAITS_MS.length) return res;
    await res.body?.cancel().catch(() => {});
    await new Promise((resolve) => setTimeout(resolve, WAITS_MS[i] + Math.random() * 200));
    init.signal?.throwIfAborted();
  }
}

/** A Dari hint for the usual ElevenLabs problems. */
function hint(status: number, body: string): string {
  if (status === 429) return "سرویس صدا همین حالا بسیار مصروف است. کمی بعد دوباره امتحان کنید.";
  if (/permission/i.test(body)) {
    const what = /speech_to_text/i.test(body)
      ? "Speech to Text"
      : /text_to_speech/i.test(body)
        ? "Text to Speech"
        : "Text to Speech و Speech to Text";
    return `کلید ElevenLabs اجازه «${what}» را ندارد. در ElevenLabs این اجازه را برای کلید فعال کنید.`;
  }
  if (/library voices/i.test(body)) return "پلان رایگان ElevenLabs صداهای Voice Library را از راه API اجازه نمی‌دهد.";
  if (/voice.*(not.*found|does not exist)|voice_not_found/i.test(body))
    return "صدای انتخاب‌شده پیدا نشد. ELEVENLABS_VOICE_ID را بررسی کنید.";
  if (status === 401) return "کلید ElevenLabs درست نیست.";
  if (/quota|credits|insufficient/i.test(body)) return "اعتبار ElevenLabs تمام شده است.";
  if (/free.*(plan|tier)|upgrade|subscription/i.test(body)) return "این کار در پلان رایگان ElevenLabs از راه API ممکن نیست.";
  return "";
}

/** Ready-made voices every account can use, also on the free plan: Sarah and George. */
const DEFAULT_VOICE = "EXAVITQu4vr4xnSDxMaL";
const DEFAULT_MAN = "JBFqnCBsd6RMkjVDRZzb";

/** Dari text → MP3 audio (a streaming response body). Tries the newest Persian-capable models in turn. */
export async function synthesize(text: string, { man, signal }: { man?: boolean; signal?: AbortSignal } = {}): Promise<Response> {
  const key = env("ELEVENLABS_API_KEY");
  if (!key) throw new VoiceError("صدای معلم تنظیم نشده است.", 503);
  // Change the voices with ELEVENLABS_VOICE_ID and ELEVENLABS_VOICE_ID_MAN.
  const standard = man ? DEFAULT_MAN : DEFAULT_VOICE;
  let voice = env(man ? "ELEVENLABS_VOICE_ID_MAN" : "ELEVENLABS_VOICE_ID") || standard;
  const models = [...new Set([env("ELEVENLABS_MODEL"), "eleven_v3", "eleven_multilingual_v2"].filter(Boolean))];
  let last = "";
  for (let i = 0; i < models.length; i++) {
    const model = models[i];
    const res = await whenFree(`${ELEVEN}/text-to-speech/${encodeURIComponent(voice)}?output_format=mp3_44100_64`, {
      method: "POST",
      headers: { "xi-api-key": key, "Content-Type": "application/json", Accept: "audio/mpeg" },
      body: JSON.stringify({ text, model_id: model }),
      signal,
    });
    if (res.ok && res.body) return res;
    const body = await res.text().catch(() => "");
    last = reason(res.status, body);
    console.error("[voice] ElevenLabs TTS failed", model, last);
    const h = hint(res.status, body);
    // The free plan refuses Voice Library voices through the API: use the default voice instead.
    if (/library voices/i.test(body) && voice !== standard) {
      voice = standard;
      i--;
      continue;
    }
    // Key, credits or voice problems won't be fixed by another model.
    if (h) throw new VoiceError(`${h} (${last})`, 502);
  }
  throw new VoiceError(`صدای معلم ساخته نشد. (${last})`, 502);
}

/** A one-time pass (good for 15 minutes) that lets a browser listen live with ElevenLabs Scribe. */
export async function listenPass(signal?: AbortSignal): Promise<string> {
  const key = env("ELEVENLABS_API_KEY");
  if (!key) throw new VoiceError("شنیدن صدا تنظیم نشده است.", 503);
  const res = await fetch(`${ELEVEN}/single-use-token/realtime_scribe`, { method: "POST", headers: { "xi-api-key": key }, signal });
  const body = await res.text().catch(() => "");
  if (!res.ok) {
    console.error("[voice] no pass for live listening", reason(res.status, body));
    throw new VoiceError(`${hint(res.status, body)} (${reason(res.status, body)})`.trim());
  }
  return (JSON.parse(body) as { token: string }).token;
}

async function elevenSTT(audio: Blob, filename: string, signal?: AbortSignal): Promise<string> {
  const models = [...new Set([env("ELEVENLABS_STT_MODEL"), "scribe_v2", "scribe_v1"].filter(Boolean))];
  // Persian as ISO 639-3, ISO 639-1, then let it detect the language.
  const attempts = models.flatMap((m) => [
    { model: m, lang: "fas" },
    { model: m, lang: "fa" },
    { model: m, lang: "" },
  ]);
  let last = "";
  for (const a of attempts) {
    const form = new FormData();
    form.append("file", audio, filename);
    form.append("model_id", a.model);
    form.append("tag_audio_events", "false");
    if (a.lang) form.append("language_code", a.lang);
    const res = await whenFree(`${ELEVEN}/speech-to-text`, {
      method: "POST",
      headers: { "xi-api-key": env("ELEVENLABS_API_KEY") },
      body: form,
      signal,
    });
    if (res.ok) return (((await res.json()) as { text?: string }).text ?? "").trim();
    const body = await res.text().catch(() => "");
    last = reason(res.status, body);
    console.error("[voice] ElevenLabs STT failed", a, last);
    const h = hint(res.status, body);
    if (h) throw new VoiceError(`${h} (${last})`, 502);
    if (res.status >= 500 || res.status === 429) break; // not a model/language problem
  }
  throw new VoiceError(`صدای شما به متن تبدیل نشد. (${last})`, 502);
}

/** Drops notes like «[دیگر گوینده]» or "(music)" that describe the sound instead of what was said. */
export const onlyWords = (text: string) => text.replace(/\[[^\]]*\]|\([^)]*\)/g, " ").replace(/\s+/g, " ").trim();

/** Recorded speech (webm/ogg/mp4) → text, in Persian. */
export async function transcribe(audio: Blob, filename: string, signal?: AbortSignal): Promise<string> {
  return onlyWords(await rawTranscript(audio, filename, signal));
}

async function rawTranscript(audio: Blob, filename: string, signal?: AbortSignal): Promise<string> {
  const { listen } = voiceConfig();
  if (!listen) throw new VoiceError("شنیدن صدا تنظیم نشده است.", 503);
  if (listen === "elevenlabs") return elevenSTT(audio, filename, signal);
  const form = new FormData();
  form.append("file", audio, filename);
  form.append("model", env("GROQ_STT_MODEL") || "whisper-large-v3-turbo");
  form.append("language", "fa");
  form.append("response_format", "json");
  const res = await whenFree(`${GROQ}/audio/transcriptions`, {
    method: "POST",
    headers: { Authorization: `Bearer ${env("GROQ_API_KEY")}` },
    body: form,
    signal,
  });
  if (!res.ok) {
    const last = reason(res.status, await res.text().catch(() => ""));
    console.error("[voice] Groq STT failed", last);
    throw new VoiceError(`صدای شما به متن تبدیل نشد. (Groq ${last})`, 502);
  }
  return (((await res.json()) as { text?: string }).text ?? "").trim();
}

/** For /api/speech/check: try each part once and report what happened. */
export async function checkVoice(): Promise<Record<string, string>> {
  const out: Record<string, string> = {};
  const cfg = voiceConfig();
  out.speak = cfg.speak ?? "none (no ELEVENLABS_API_KEY)";
  out.listen = cfg.listen ?? "none (no GROQ_API_KEY or ELEVENLABS_API_KEY)";
  out.voice_id = env("ELEVENLABS_VOICE_ID") || `${DEFAULT_VOICE} (default)`;
  if (cfg.speak) {
    try {
      const res = await synthesize("سلام");
      const bytes = (await res.arrayBuffer()).byteLength;
      out.speak_test = `OK (${bytes} bytes of audio)`;
    } catch (e) {
      out.speak_test = `FAILED: ${(e as Error).message}`;
    }
  }
  if (cfg.listen) {
    // A second of quiet audio: success means the key, model and language are accepted.
    const wav = new Uint8Array(44 + 32000);
    const v = new DataView(wav.buffer);
    const t = (o: number, s: string) => [...s].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)));
    t(0, "RIFF");
    v.setUint32(4, 36 + 32000, true);
    t(8, "WAVEfmt ");
    v.setUint32(16, 16, true);
    v.setUint16(20, 1, true);
    v.setUint16(22, 1, true);
    v.setUint32(24, 16000, true);
    v.setUint32(28, 32000, true);
    v.setUint16(32, 2, true);
    v.setUint16(34, 16, true);
    t(36, "data");
    v.setUint32(40, 32000, true);
    try {
      const text = await transcribe(new Blob([wav], { type: "audio/wav" }), "check.wav");
      out.listen_test = `OK (heard: "${text}")`;
    } catch (e) {
      out.listen_test = `FAILED: ${(e as Error).message}`;
    }
  }
  return out;
}
