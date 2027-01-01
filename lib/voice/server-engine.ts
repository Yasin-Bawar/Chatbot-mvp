"use client";

/**
 * Voice through this app's server (lib/server/voice.ts):
 * - speaking: each sentence becomes an MP3 from /api/speech/tts (ElevenLabs),
 *   fetched ahead of time while the previous sentence plays, and played while
 *   it is still arriving;
 * - listening: the microphone is read without gaps, and the last half second is
 *   always kept, so the first word of a sentence is complete. While the student
 *   talks, the sound goes to ElevenLabs live (scribe.ts). If that fails, the
 *   recording is sent to /api/speech/stt when they stop.
 */

import type { Hush, Listener } from "./engines";
import { openMic, type Mic } from "./mic";
import { loudness, mouth } from "./mouth";
import { join, RATE, rms, toPcm16, wav } from "./pcm";
import { LiveScribe } from "./scribe";
import { endPause, LONGEST_TURN_MS, onlyWords, SpeechGate } from "./turn";

/* ---------- audio playback ---------- */

let player: HTMLAudioElement | null = null;

/** A 0.05 s silent WAV, to unlock audio playback inside a tap (needed on iPhones). */
function silentWav(): string {
  const samples = 800;
  const bytes = new Uint8Array(44 + samples * 2);
  const view = new DataView(bytes.buffer);
  const text = (o: number, s: string) => [...s].forEach((c, i) => view.setUint8(o + i, c.charCodeAt(0)));
  text(0, "RIFF");
  view.setUint32(4, 36 + samples * 2, true);
  text(8, "WAVEfmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, 16000, true);
  view.setUint32(28, 32000, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  text(36, "data");
  view.setUint32(40, samples * 2, true);
  let bin = "";
  bytes.forEach((b) => (bin += String.fromCharCode(b)));
  return `data:audio/wav;base64,${btoa(bin)}`;
}

/** Call inside the "start lesson" tap, before anything async. */
export function unlockAudio() {
  if (typeof window === "undefined") return;
  player ??= new Audio();
  player.src = silentWav();
  player.play().catch(() => {});
}

export interface ServerSpeaker {
  prefetch: (text: string) => void;
  speak: (text: string) => Promise<void>;
  stopSpeaking: () => void;
  isSpeaking: () => boolean;
  /** Speak softly or pause for a moment: somebody else seems to be talking. */
  hush: (how: Hush) => void;
  /** Resolves as soon as the voice is not on hold. */
  released: () => Promise<void>;
  lastError: () => string;
}

const MP3 = "audio/mpeg";
/** Enough sound to start with (about a quarter of a second). */
const FIRST_BYTES = 2000;

/** One sentence as sound, perhaps still arriving. */
class Clip {
  readonly parts: Uint8Array<ArrayBuffer>[] = [];
  done = false;
  broken = false;
  private bytes = 0;
  private wake: (() => void)[] = [];
  private blobUrl = "";

  add(part: Uint8Array<ArrayBuffer>) {
    this.parts.push(part);
    this.bytes += part.length;
    this.changed();
  }
  end(broken: boolean) {
    this.done = true;
    this.broken = broken;
    this.changed();
  }
  private changed() {
    const wake = this.wake;
    this.wake = [];
    wake.forEach((w) => w());
  }
  next() {
    return new Promise<void>((resolve) => this.wake.push(resolve));
  }
  async until(ready: () => boolean) {
    while (!ready() && !this.done) await this.next();
  }
  started = () => this.until(() => this.bytes >= FIRST_BYTES);
  whole = () => this.until(() => false);
  /** The address of the complete sound. */
  url() {
    return (this.blobUrl ||= URL.createObjectURL(new Blob(this.parts, { type: MP3 })));
  }
  free() {
    if (this.blobUrl) URL.revokeObjectURL(this.blobUrl);
  }
}

const canStream = () => typeof MediaSource !== "undefined" && MediaSource.isTypeSupported(MP3);

/** Feeds a clip that is still arriving to the player. */
function streamUrl(clip: Clip): string {
  const source = new MediaSource();
  const url = URL.createObjectURL(source);
  source.addEventListener(
    "sourceopen",
    async () => {
      URL.revokeObjectURL(url);
      try {
        const buffer = source.addSourceBuffer(MP3);
        const settled = () => new Promise<void>((resolve) => buffer.addEventListener("updateend", () => resolve(), { once: true }));
        for (let i = 0; ; i++) {
          while (i >= clip.parts.length && !clip.done) await clip.next();
          if (i >= clip.parts.length || source.readyState !== "open") break;
          const ok = settled();
          buffer.appendBuffer(clip.parts[i]);
          await ok;
        }
        if (source.readyState === "open") source.endOfStream();
      } catch (err) {
        console.warn("[voice] streaming the voice failed", err);
        if (source.readyState === "open") source.endOfStream("decode");
      }
    },
    { once: true },
  );
  return url;
}

/** The device's own voice, for sentences the server could not speak; without a Persian voice it only shows them. */
export interface DeviceVoice {
  canSpeak: boolean;
  speak: (text: string) => Promise<void>;
  stopSpeaking: () => void;
}

export function serverSpeaker(man: () => boolean, device: () => Promise<DeviceVoice>): ServerSpeaker {
  const audio = (player ??= new Audio());
  const cache = new Map<string, Promise<Clip | null>>();
  let controller = new AbortController();
  /** Voices are made one after another: the service allows only a few at the same time. */
  let line: Promise<unknown> = Promise.resolve();
  let epoch = 0;
  let speaking = false;
  /** The sentence is spoken by the device. */
  let onDevice = false;
  /** ElevenLabs has no credits left: do not ask again in this lesson. */
  let noCredit = false;
  let finish: (() => void) | null = null;
  let reason = "";
  let error = "";
  let hushed: Hush = "off";
  let onRelease: (() => void)[] = [];

  const hush = (how: Hush) => {
    if (how === hushed) return;
    const held = hushed === "hold";
    hushed = how;
    audio.volume = how === "soft" ? 0.2 : 1;
    if (onDevice) {
      if (how === "hold") speechSynthesis.pause();
      else if (held) speechSynthesis.resume();
    }
    if (how === "hold") {
      if (speaking) {
        audio.pause();
        mouth.stop();
      }
    } else if (held) {
      if (speaking) void audio.play().catch(() => finish?.());
      onRelease.forEach((go) => go());
      onRelease = [];
    }
  };

  /** Asks for the voice; the clip is ready when its first sound is here. */
  const make = async (text: string, signal: AbortSignal): Promise<Clip | null> => {
    // Two tries, for a short break in the internet.
    for (let i = 0; i < 2 && !signal.aborted && !noCredit; i++) {
      try {
        const r = await fetch("/api/speech/tts", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ text, man: man() }),
          signal,
        });
        if (r.ok && r.body) {
          const clip = new Clip();
          void receive(r.body.getReader(), clip);
          await clip.started();
          if (clip.parts.length) return clip;
        }
        const problem = r.ok ? null : ((await r.json().catch(() => null)) as { error?: string; noCredit?: boolean } | null);
        reason = r.ok ? "صدای معلم نرسید." : (problem?.error ?? "صدای معلم ساخته نشد.");
        noCredit ||= Boolean(problem?.noCredit);
      } catch {
        reason = "صدای معلم نرسید. انترنت را بررسی کنید.";
      }
    }
    return null;
  };

  const receive = async (reader: ReadableStreamDefaultReader<Uint8Array<ArrayBuffer>>, clip: Clip) => {
    try {
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        clip.add(value);
      }
      clip.end(false);
    } catch {
      clip.end(true); // what has arrived can still be heard
    }
  };

  const load = (text: string) => {
    let p = cache.get(text);
    if (!p) {
      const { signal } = controller;
      p = line.then(() => make(text, signal));
      line = p.then((clip) => clip?.whole());
      cache.set(text, p);
    }
    return p;
  };

  /** Plays the sound; false when the browser could not. */
  const play = (text: string, clip: Clip, url: string) =>
    new Promise<boolean>((resolve) => {
      speaking = true;
      const end = (played: boolean) => {
        if (finish !== stop) return;
        finish = null;
        speaking = false;
        audio.onended = null;
        audio.onerror = null;
        audio.onplaying = null;
        mouth.stop();
        resolve(played);
      };
      const stop = () => end(true);
      finish = stop;
      audio.onended = stop;
      audio.onerror = () => end(false);
      audio.src = url;
      let levels: Float32Array | null = null;
      const move = () => (levels ? mouth.followSound(levels, () => audio.currentTime) : mouth.followText(text));
      // At the start, and when it goes on after a pause.
      audio.onplaying = () => finish === stop && move();
      // Switch to the real loudness of this recording as soon as it is measured.
      void clip
        .whole()
        .then(() => loudness(clip.url()))
        .then((l) => {
          levels = l;
          if (l && finish === stop && mouth.isOpen()) move();
        });
      if (hushed === "hold") return; // hush() starts it
      audio.play().catch((err: Error) => {
        if (hushed !== "hold" || err.name !== "AbortError") end(false);
      });
    });

  /** The server has no voice for it: the device speaks, or the sentence stays on screen for as long as it takes to read. */
  const speakOnDevice = async (text: string, mine: number) => {
    const voice = await device();
    if (mine !== epoch) return;
    if (voice.canSpeak) error = ""; // the student hears it after all
    onDevice = true;
    finish = () => voice.stopSpeaking();
    await voice.speak(text);
    onDevice = false;
    finish = null;
  };

  return {
    prefetch: (text) => void load(text),
    async speak(text) {
      const mine = epoch;
      const clip = await load(text);
      if (mine !== epoch) return; // interrupted meanwhile
      cache.delete(text);
      error = clip ? "" : reason;
      if (clip) {
        if (!clip.done && canStream() && (await play(text, clip, streamUrl(clip)))) return;
        if (mine !== epoch) return;
        await clip.whole();
        if (mine !== epoch) return;
        const played = await play(text, clip, clip.url());
        setTimeout(() => clip.free(), 1000);
        if (played || mine !== epoch) return;
        error = "مرورگر صدا را پخش نکرد.";
      }
      await speakOnDevice(text, mine);
    },
    stopSpeaking() {
      epoch++;
      controller.abort();
      controller = new AbortController();
      line = Promise.resolve();
      cache.clear();
      audio.pause();
      speaking = false;
      hush("off");
      finish?.();
    },
    isSpeaking: () => speaking || onDevice,
    hush,
    released: () => (hushed === "hold" ? new Promise((resolve) => onRelease.push(resolve)) : Promise.resolve()),
    lastError: () => error,
  };
}

/* ---------- listening ---------- */

export interface ServerListener {
  /** `outOfCredit`: the service cannot listen any more; somebody else has to. */
  listen: (l: Listener, outOfCredit: () => void) => Promise<void>;
  stopListening: () => void;
  /** The teacher is done and waits for an answer: be ready for the first word. */
  expect: () => void;
}

/** Sound kept from before the student was noticed (the start of their first word). */
const BEFORE = RATE / 2;

interface Talk {
  sound: Int16Array[];
  ms: number;
  /** The teacher was talking when this began, so it may be the teacher's own voice. */
  overlap: boolean;
  heard: string;
  sure: number;
  /** When the heard words last changed (ms of this talk). */
  newsAt: number;
  /** How long it was loud while the teacher was silent: then it is the student for sure. */
  alone: number;
}

class NoCredit extends Error {}

export function serverListener({
  live,
  teacherTalking,
  terms,
}: {
  /** ElevenLabs can listen live; otherwise every sentence is sent as a recording. */
  live: boolean;
  teacherTalking: () => boolean;
  /** Words to expect in this lesson. */
  terms: () => string[];
}): ServerListener {
  let mic: Mic | null = null;
  let scribe: LiveScribe | null = null;
  let round = 0;

  const stopListening = () => {
    round++;
    mic?.close();
    mic = null;
    scribe?.close();
    scribe = null;
  };

  const sendRecording = async (sound: Int16Array): Promise<string> => {
    const form = new FormData();
    form.append("audio", new Blob([wav(sound)], { type: "audio/wav" }), "speech.wav");
    form.append("terms", terms().join("|"));
    const r = await fetch("/api/speech/stt", { method: "POST", body: form });
    const data = (await r.json().catch(() => ({}))) as { text?: string; error?: string; noCredit?: boolean };
    if (data.noCredit) throw new NoCredit();
    if (!r.ok) throw new Error(data.error ?? "صدای شما به متن تبدیل نشد.");
    return data.text ?? "";
  };

  return {
    async listen(l, outOfCredit) {
      stopListening();
      const mine = round;
      const gate = new SpeechGate();
      let before: Int16Array[] = [];
      let talk: Talk | null = null;
      /** Sentences are handed over in the order they were said. */
      let order: Promise<unknown> = Promise.resolve();

      const ears = live
        ? new LiveScribe(terms, (text, sure) => {
            if (!talk || mine !== round) return;
            const heard = onlyWords(text);
            // The same words again only make the listener surer.
            talk.sure = heard === talk.heard ? Math.max(talk.sure, sure) : sure;
            if (heard !== talk.heard) talk.newsAt = talk.ms;
            talk.heard = heard;
            if (heard) l.onPartial(heard, talk.overlap);
          })
        : null;

      const finished = (t: Talk) => {
        talk = null;
        before = [];
        const said = ears?.finish() ?? Promise.resolve(null);
        order = Promise.all([order, said]).then(async ([, text]) => {
          try {
            const words = text ?? (await sendRecording(join(t.sound)));
            if (mine === round) l.onFinal(onlyWords(words), t.overlap);
          } catch (e) {
            if (mine !== round) return;
            l.onFinal("", t.overlap);
            if (e instanceof NoCredit) return outOfCredit();
            l.onError((e as Error).message || "صدای شما به متن تبدیل نشد.");
          }
        });
      };

      const onSound = (samples: Float32Array, ms: number) => {
        if (mine !== round) return;
        const loud = rms(samples);
        const pcm = toPcm16(samples);
        const echo = teacherTalking();
        if (!talk) {
          before.push(pcm);
          while (before.length > 1 && before.reduce((n, p) => n + p.length, 0) - before[0].length >= BEFORE) before.shift();
          if (!gate.started(loud, ms, echo)) return;
          talk = { sound: before, ms: 0, overlap: echo, heard: "", sure: 0, newsAt: 0, alone: 0 };
          before = [];
          ears?.begin(join(talk.sound));
          l.onSpeechStart?.();
          return;
        }
        const t = talk;
        t.sound.push(pcm);
        t.ms += ms;
        ears?.add(pcm);
        if (gate.talking(loud, ms) && !echo) t.alone += ms;
        if (t.alone > 400) t.overlap = false;
        const liveNow = Boolean(ears?.works);
        // A noise that stays (a fan, a class next door): no words, or no new ones.
        const noise = liveNow && (t.heard ? t.ms - t.newsAt > 2500 && t.sure >= 0.3 : t.ms > 6000);
        if (noise) gate.learn(loud);
        if (noise || gate.quietMs >= endPause(t.heard, liveNow ? t.sure : undefined) || t.ms > LONGEST_TURN_MS) finished(t);
      };

      let opened: Mic;
      try {
        opened = await openMic(onSound);
      } catch {
        l.onError("اجازه استفاده از میکروفون داده نشد.", true);
        return;
      }
      if (mine !== round) {
        opened.close(); // switched off while the browser was asking
        return;
      }
      mic = opened;
      scribe = ears;
      scribe?.warm();
    },
    stopListening,
    expect: () => scribe?.warm(),
  };
}
