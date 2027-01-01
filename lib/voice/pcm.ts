/** Sound as numbers: what the microphone gives (any rate) → 16 kHz, 16 bit, as the listener wants it. Pure; tested in tests/listen.test.ts. */

export const RATE = 16000;

/** Changes the sample rate of a stream, piece by piece, with a low-pass filter so high sounds do not turn into noise. */
export class Resampler {
  private readonly step: number;
  private readonly half: number;
  private readonly table: Float32Array;
  private held: Float32Array;
  private at: number;

  constructor(
    private readonly from: number,
    private readonly to = RATE,
  ) {
    this.step = from / to;
    const wide = Math.max(1, this.step);
    this.half = Math.ceil(6 * wide);
    this.table = new Float32Array(this.half * 64 + 2);
    for (let i = 0; i <= this.half * 64; i++) {
      const x = i / 64 / wide;
      const sinc = x === 0 ? 1 : Math.sin(Math.PI * x) / (Math.PI * x);
      this.table[i] = (sinc * 0.5 * (1 + Math.cos((Math.PI * i) / 64 / this.half))) / wide;
    }
    this.held = new Float32Array(this.half);
    this.at = this.half;
  }

  push(input: Float32Array): Float32Array {
    if (this.from === this.to) return input.slice();
    const all = new Float32Array(this.held.length + input.length);
    all.set(this.held);
    all.set(input, this.held.length);
    const count = Math.max(0, Math.ceil((all.length - this.half - this.at) / this.step));
    const out = new Float32Array(count);
    for (let n = 0; n < count; n++) {
      const t = this.at + n * this.step;
      let sum = 0;
      for (let k = Math.ceil(t - this.half); k <= t + this.half; k++) {
        sum += (all[k] ?? 0) * this.table[Math.round(Math.abs(k - t) * 64)];
      }
      out[n] = sum;
    }
    const next = this.at + count * this.step;
    const drop = Math.max(0, Math.floor(next - this.half));
    this.held = all.slice(drop);
    this.at = next - drop;
    return out;
  }
}

/** How loud a piece of sound is (0–1). */
export function rms(samples: Float32Array): number {
  let sum = 0;
  for (const v of samples) sum += v * v;
  return samples.length ? Math.sqrt(sum / samples.length) : 0;
}

export function toPcm16(samples: Float32Array): Int16Array {
  const out = new Int16Array(samples.length);
  for (let i = 0; i < samples.length; i++) out[i] = Math.max(-1, Math.min(1, samples[i])) * 32767;
  return out;
}

export function join(parts: Int16Array[]): Int16Array {
  const out = new Int16Array(parts.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const p of parts) {
    out.set(p, at);
    at += p.length;
  }
  return out;
}

export function base64(pcm: Int16Array): string {
  const bytes = new Uint8Array(pcm.buffer, pcm.byteOffset, pcm.byteLength);
  let text = "";
  for (let i = 0; i < bytes.length; i += 8192) text += String.fromCharCode(...bytes.subarray(i, i + 8192));
  return btoa(text);
}

/** A WAV file, for sending a whole recording at once. */
export function wav(pcm: Int16Array, rate = RATE): ArrayBuffer {
  const buffer = new ArrayBuffer(44 + pcm.length * 2);
  const view = new DataView(buffer);
  const text = (o: number, s: string) => [...s].forEach((c, i) => view.setUint8(o + i, c.charCodeAt(0)));
  text(0, "RIFF");
  view.setUint32(4, 36 + pcm.length * 2, true);
  text(8, "WAVEfmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, rate, true);
  view.setUint32(28, rate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  text(36, "data");
  view.setUint32(40, pcm.length * 2, true);
  for (let i = 0; i < pcm.length; i++) view.setInt16(44 + i * 2, pcm[i], true);
  return buffer;
}
