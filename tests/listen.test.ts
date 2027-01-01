import { describe, expect, it } from "vitest";
import { TEACHERS } from "@/lib/teachers";
import { base64, join, Resampler, rms, toPcm16, wav } from "@/lib/voice/pcm";
import { sessionUrl } from "@/lib/voice/scribe";
import { lessonTerms } from "@/lib/voice/terms";
import { endPause, SpeechGate } from "@/lib/voice/turn";
import { voiceLanguage } from "@/lib/server/voice";
import { parseVisual } from "@/lib/visuals/parse";

const tone = (hz: number, rate: number, seconds: number) => Float32Array.from({ length: rate * seconds }, (_, i) => Math.sin((2 * Math.PI * hz * i) / rate));
const through = (r: Resampler, all: Float32Array, size: number) => {
  const out: number[] = [];
  for (let i = 0; i < all.length; i += size) out.push(...r.push(all.slice(i, i + size)));
  return Float32Array.from(out);
};

describe("sound for the listener", () => {
  it.each([48000, 44100, 24000, 8000])("turns %i Hz into 16 kHz, in pieces, without changing a voice", (rate) => {
    const out = through(new Resampler(rate), tone(440, rate, 1), 1536);
    expect(Math.abs(out.length - 16000)).toBeLessThan(40);
    const clean = tone(440, 16000, 1);
    // The same wave, apart from the quiet first milliseconds.
    for (let i = 400; i < 15000; i += 97) expect(Math.abs(out[i] - clean[i])).toBeLessThan(0.03);
  });

  it("removes sounds that 16 kHz cannot carry instead of folding them into the voice", () => {
    const out = through(new Resampler(48000), tone(12000, 48000, 0.5), 1024);
    expect(rms(out.slice(400))).toBeLessThan(0.02);
  });

  it("writes 16-bit sound, base64 and a WAV file", () => {
    const pcm = toPcm16(Float32Array.from([0, 1, -1, 2]));
    expect([...pcm]).toEqual([0, 32767, -32767, 32767]);
    expect(base64(Int16Array.from([1, 2]))).toBe(btoa("\x01\x00\x02\x00"));
    expect([...join([Int16Array.from([1]), Int16Array.from([2, 3])])]).toEqual([1, 2, 3]);
    const file = new DataView(wav(pcm));
    expect(file.byteLength).toBe(44 + 8);
    expect(file.getUint32(24, true)).toBe(16000);
    expect(file.getInt16(46, true)).toBe(32767);
  });
});

describe("when the student starts and stops", () => {
  const ms = 32;
  const start = (gate: SpeechGate, loud: number, echo = false, tries = 20) => {
    for (let i = 1; i <= tries; i++) if (gate.started(loud, ms, echo)) return i * ms;
    return null;
  };

  it("notices a voice quickly, but not a click or the quiet room", () => {
    const gate = new SpeechGate();
    for (let i = 0; i < 50; i++) expect(gate.started(0.004, ms)).toBe(false);
    expect(gate.started(0.2, ms)).toBe(false);
    for (let i = 0; i < 5; i++) expect(gate.started(0.004, ms)).toBe(false);
    expect(start(gate, 0.1)).toBeLessThanOrEqual(130);
  });

  it("needs a clearer voice while the teacher is talking", () => {
    expect(start(new SpeechGate(), 0.03)).not.toBeNull();
    expect(start(new SpeechGate(), 0.03, true)).toBeNull();
    expect(start(new SpeechGate(), 0.1, true)).toBeLessThanOrEqual(260);
  });

  it("hears the end of a sentence also next to a loud fan", () => {
    const gate = new SpeechGate();
    // The teacher talked over the fan, so there was no quiet moment before.
    for (let i = 0; i < 60; i++) gate.started(i % 4 ? 0.06 : 0.035, ms, true);
    for (let i = 0; i < 50; i++) gate.talking(i % 6 ? 0.2 : 0.05, ms);
    for (let i = 0; i < 12; i++) gate.talking(0.036 + (i % 3) / 500, ms);
    expect(gate.quietMs).toBeGreaterThan(300);
  });

  it("gets used to a noise that stays", () => {
    const gate = new SpeechGate();
    expect(start(gate, 0.05)).not.toBeNull();
    gate.learn(0.05);
    expect(start(gate, 0.05)).toBeNull();
    expect(start(gate, 0.3)).not.toBeNull();
  });

  it("answers soon after a whole question and waits for a student who is thinking", () => {
    expect(endPause("احمد شاه بابا در کدام سال پادشاه شد؟", 0.86)).toBeLessThanOrEqual(400);
    expect(endPause("پایتخت امپراتوری غزن-", 0.01)).toBeGreaterThanOrEqual(1200);
    expect(endPause("مقاومت و ولتاژ", 0.07)).toBeGreaterThanOrEqual(1200);
    // A connecting word at the end counts more than the listener's guess.
    expect(endPause("می‌خواهم بدانم که", 0.9)).toBe(1300);
    expect(endPause("هرات و", 0.7)).toBe(1300);
    // Recordings have no live words and no guess.
    expect(endPause("")).toBe(800);
  });
});

describe("words to expect", () => {
  const durrani = parseVisual("globe", '{"title": "امپراتوری درانی", "empires": ["durrani"], "markers": [{"lat": 29.4, "lon": 77, "label": "پانی‌پت"}]}');

  it("stays inside ElevenLabs' limits for every teacher", () => {
    for (const t of TEACHERS) {
      const terms = lessonTerms(t.id, t.topics[0] ?? "", durrani);
      expect(terms.length).toBeGreaterThan(12);
      expect(terms.length).toBeLessThanOrEqual(50);
      for (const w of terms) {
        expect(w.length).toBeLessThanOrEqual(20);
        expect(w).not.toMatch(/[<>{}[\]\\،,]/);
      }
    }
  });

  it("puts what is on the screen first", () => {
    const terms = lessonTerms("history", "قلمرو احمد شاه بابا", durrani);
    expect(terms.slice(0, 4)).toContain("پانی‌پت");
    expect(terms).toContain("قلمرو احمد شاه بابا");
  });

  it("asks for Persian first, and Pashto and English too", () => {
    const url = new URL(sessionUrl("pass", ["هندوکش", "دریای آمو"]));
    expect(url.searchParams.get("language_code")).toBe("fas");
    expect(url.searchParams.getAll("secondary_languages")).toEqual(["pus", "eng"]);
    expect(url.searchParams.getAll("keyterms")).toEqual(["هندوکش", "دریای آمو"]);
    expect(url.searchParams.get("token")).toBe("pass");
  });

  it("tells the voice which language a sentence is in", () => {
    expect(voiceLanguage("سلام")).toBe("fa");
    expect(voiceLanguage("تاسو څنګه یاست؟ ښه یم")).toBe("ps");
    expect(voiceLanguage("I go to school.")).toBeUndefined();
  });
});
