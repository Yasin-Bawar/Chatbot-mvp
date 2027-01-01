/** When does the student start and finish talking? Pure; tested in tests/listen.test.ts. */

/** The last seconds of loudness, to know how loud the room itself is. */
const MEMORY_MS = 4000;

/** Sound that is clearly louder than the room, for long enough to be a voice and not a click. */
export class SpeechGate {
  private past: { loudness: number; ms: number }[] = [];
  private pastMs = 0;
  /** The quietest tenth of the last seconds: also while somebody talks, there are short gaps. */
  private room = 0.006;
  private loudMs = 0;
  /** How long it has been quiet since the last loud sound. */
  quietMs = 0;

  private remember(loudness: number, ms: number) {
    this.past.push({ loudness, ms });
    this.pastMs += ms;
    while (this.pastMs > MEMORY_MS) this.pastMs -= this.past.shift()!.ms;
    if (this.pastMs < 900) return; // too early to know
    const sorted = this.past.map((p) => p.loudness).sort((a, b) => a - b);
    this.room = sorted[Math.floor(sorted.length / 10)];
  }

  /** `echo`: the teacher's own voice is playing, so the student must be clearly louder. */
  private bar(echo: boolean): number {
    return Math.max(0.015, this.room * 2.7) * (echo ? 2 : 1);
  }

  /** While nobody talks: true when somebody starts. */
  started(loudness: number, ms: number, echo = false): boolean {
    this.remember(loudness, ms);
    if (loudness > this.bar(echo)) this.loudMs += ms;
    // Short gaps inside a word do not start the count again.
    else this.loudMs = Math.max(0, this.loudMs - ms);
    if (this.loudMs < (echo ? 220 : 90)) return false;
    this.loudMs = 0;
    this.quietMs = 0;
    return true;
  }

  /** While the student talks; true when this piece is loud. */
  talking(loudness: number, ms: number): boolean {
    this.remember(loudness, ms);
    const loud = loudness >= this.bar(false) * 0.7;
    this.quietMs = loud ? 0 : this.quietMs + ms;
    return loud;
  }

  /** It was no voice but a noise that stays (a fan, a class next door): this is how loud the room is now. */
  learn(loudness: number) {
    this.past = [{ loudness, ms: MEMORY_MS }];
    this.pastMs = MEMORY_MS;
    this.room = loudness;
    this.loudMs = 0;
  }
}

/** Words after which a Dari sentence goes on: the student is only thinking. */
const GOES_ON = new Set(
  "و که اگر چون یا اما ولی تا از به در با برای وقتی یعنی مثلا بعد پس هم را این آن یک درباره مورد زیرا the a to of and or but because".split(" "),
);

/**
 * How long to wait in silence before the student's turn is over (ms).
 * `sure` is how sure the live listener is that the sentence is complete (0–1).
 * Measured with Dari questions: above 0.55 for whole ones, near 0 for ones cut in the middle.
 */
export function endPause(heard: string, sure?: number): number {
  const text = heard.replace(/[.…،,\-\s]+$/u, "");
  if (!text) return 800;
  const last = text.split(/\s+/).at(-1)!.replace(/[^\p{L}\p{N}\u200c]/gu, "");
  const openEnded = GOES_ON.has(last) || /(…|\.{2,}|[،,-])\s*$/u.test(heard.trim());
  if (sure === undefined) return openEnded ? 1300 : 700;
  if (openEnded) return 1300;
  if (sure >= 0.8) return 350;
  if (sure >= 0.55) return 500;
  return sure >= 0.3 ? 700 : 1200;
}

/** Drops notes like «[دیگر گوینده]» or "(music)" that describe the sound instead of what was said. */
export const onlyWords = (text: string) =>
  text
    .replace(/\[[^\]]*\]|\([^)]*\)/g, " ")
    .replace(/\s+/g, " ")
    .trim();

/** Nobody waits longer than this for the end of a turn. */
export const LONGEST_TURN_MS = 45_000;
