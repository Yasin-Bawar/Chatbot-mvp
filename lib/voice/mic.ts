"use client";

import { RATE, Resampler } from "./pcm";

/** Reads the microphone without gaps: small pieces of 16 kHz sound, about 30 a second. */

const WORKLET = `registerProcessor("mic", class extends AudioWorkletProcessor {
  constructor() { super(); this.parts = []; this.size = 0; }
  process([input]) {
    const c = input && input[0];
    if (c) {
      this.parts.push(c.slice()); this.size += c.length;
      if (this.size >= sampleRate * 0.032) {
        const all = new Float32Array(this.size); let at = 0;
        for (const p of this.parts) { all.set(p, at); at += p.length; }
        this.parts = []; this.size = 0;
        this.port.postMessage(all, [all.buffer]);
      }
    }
    return true;
  }
});`;

export interface Mic {
  close: () => void;
}

/** Throws when the browser may not use the microphone. */
export async function openMic(onSound: (samples: Float32Array, ms: number) => void): Promise<Mic> {
  const stream = await navigator.mediaDevices.getUserMedia({
    audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true, channelCount: 1 },
  });
  const ctx = new AudioContext({ latencyHint: "interactive" });
  void ctx.resume().catch(() => {}); // some browsers start it paused, and then hear nothing
  const resampler = new Resampler(ctx.sampleRate);
  const take = (raw: Float32Array) => {
    const samples = resampler.push(raw);
    if (samples.length) onSound(samples, (samples.length / RATE) * 1000);
  };
  const source = ctx.createMediaStreamSource(stream);
  let node: AudioNode;
  try {
    const url = URL.createObjectURL(new Blob([WORKLET], { type: "text/javascript" }));
    await ctx.audioWorklet.addModule(url).finally(() => URL.revokeObjectURL(url));
    const worklet = new AudioWorkletNode(ctx, "mic", { channelCount: 1, channelCountMode: "explicit" });
    worklet.port.onmessage = (e: MessageEvent<Float32Array>) => take(e.data);
    node = worklet;
  } catch {
    // Older browsers.
    const old = ctx.createScriptProcessor(2048, 1, 1);
    old.onaudioprocess = (e) => take(e.inputBuffer.getChannelData(0).slice());
    node = old;
  }
  source.connect(node);
  node.connect(ctx.destination); // silent, but without it some browsers stop reading
  return {
    close() {
      source.disconnect();
      node.disconnect();
      stream.getTracks().forEach((t) => t.stop());
      void ctx.close().catch(() => {});
    },
  };
}
