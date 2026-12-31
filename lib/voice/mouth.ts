/**
 * How open the teacher's mouth is right now (0–1), for the 3D character.
 * - Real recordings: the loudness of the sound itself, measured once per
 *   sentence, read at the audio's current time. The sound is never re-routed
 *   (that can mute it on iPhones).
 * - Browser voices and silent reading: an estimate from the letters.
 */

const MS_PER_LETTER = 68;
const VOWELS = /[اآأإیوeaiouۀەهۍې]/;
const STEP_S = 0.04;

type Source =
  | { kind: "text"; text: string; from: number; startedAt: number }
  | { kind: "sound"; levels: Float32Array; time: () => number };

let source: Source | null = null;

/** How long a sentence stays on screen when there is no voice. */
export function readingTime(text: string): number {
  return Math.min(9000, 500 + text.length * MS_PER_LETTER);
}

export const mouth = {
  followText(text: string) {
    source = { kind: "text", text, from: 0, startedAt: performance.now() };
  },
  /** The voice reached this letter (browser "boundary" events). */
  seek(letter: number) {
    if (source?.kind === "text") source = { ...source, from: letter, startedAt: performance.now() };
  },
  followSound(levels: Float32Array, time: () => number) {
    source = { kind: "sound", levels, time };
  },
  stop() {
    source = null;
  },
  isOpen: () => source !== null,
  /** How much of the sentence has been spoken (0–1); null while silent. */
  progress(now = performance.now()): number | null {
    if (!source) return null;
    const done =
      source.kind === "sound"
        ? source.time() / Math.max(STEP_S, source.levels.length * STEP_S)
        : (source.from + (now - source.startedAt) / MS_PER_LETTER) / Math.max(1, source.text.length);
    return Math.min(1, Math.max(0, done));
  },
  level(now = performance.now()): number {
    if (!source) return 0;
    if (source.kind === "sound") return source.levels[Math.floor(source.time() / STEP_S)] ?? 0;
    const at = source.from + (now - source.startedAt) / MS_PER_LETTER;
    const i = Math.floor(at);
    // The voice is slower than the estimate: keep moving gently until it stops.
    const letter = source.text[i] ?? (Math.floor(at / 2) % 3 ? "ا" : " ");
    if (/[\s.,!?؟،؛…۔]/.test(letter)) return 0.05;
    const wave = 0.75 + 0.25 * Math.sin(at * 2.4);
    return (VOWELS.test(letter) ? 0.85 : 0.35) * wave;
  },
};

/** The loudness of a recording in 40 ms steps, scaled to 0–1; null if the browser cannot measure it. */
export async function loudness(url: string): Promise<Float32Array | null> {
  try {
    const data = await (await fetch(url)).arrayBuffer();
    const ctx = new OfflineAudioContext(1, 1, 22050);
    const sound = await ctx.decodeAudioData(data);
    return levelsOf(sound.getChannelData(0), sound.sampleRate);
  } catch {
    return null;
  }
}

export function levelsOf(samples: Float32Array, rate: number): Float32Array {
  const size = Math.max(1, Math.floor(rate * STEP_S));
  const levels = new Float32Array(Math.ceil(samples.length / size));
  let max = 0;
  for (let i = 0; i < levels.length; i++) {
    let sum = 0;
    const end = Math.min(samples.length, (i + 1) * size);
    for (let j = i * size; j < end; j++) sum += samples[j] * samples[j];
    levels[i] = Math.sqrt(sum / (end - i * size));
    max = Math.max(max, levels[i]);
  }
  if (max > 0.001) for (let i = 0; i < levels.length; i++) levels[i] = Math.min(1, Math.pow(levels[i] / max, 0.7) * 1.05);
  return levels;
}
