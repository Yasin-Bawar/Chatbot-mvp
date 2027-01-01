"use client";

import { mouth, readingTime } from "./mouth";
import { serverListener, serverSpeaker } from "./server-engine";

/**
 * Hearing and speaking for the voice teachers:
 * - "server": ElevenLabs voice, and live listening with ElevenLabs Scribe (or
 *   recordings to Groq/ElevenLabs), with the keys on this app's server
 *   (lib/voice/server-engine.ts). Used when those keys are set.
 * - "azure": Microsoft Azure Speech (natural Persian voice and recognition).
 *   Used when the server has AZURE_SPEECH_KEY and AZURE_SPEECH_REGION; the
 *   browser only gets a short-lived token from /api/speech/token.
 * - "browser": the browser's own speech, free. Listening works in Chrome and
 *   Edge; a Persian voice is built into Edge (and some phones).
 */

export interface Listener {
  /** Somebody makes a sound; it may still turn out to be no speech. */
  onSpeechStart?: () => void;
  /** `overlap`: it began while the teacher was talking, so it may be the teacher's own voice. */
  onPartial: (text: string, overlap?: boolean) => void;
  /** What was said, once the student pauses; empty when it was only a noise. */
  onFinal: (text: string, overlap?: boolean) => void;
  /** `blocked`: the browser may not use the microphone. */
  onError: (message: string, blocked?: boolean) => void;
}

/** "soft": somebody makes a sound. "hold": these are words, so the teacher pauses until the whole sentence is known. */
export type Hush = "off" | "soft" | "hold";

export interface VoiceEngine {
  kind: "server" | "azure" | "browser";
  canListen: boolean;
  canSpeak: boolean;
  listen: (l: Listener) => Promise<void>;
  stopListening: () => void;
  /** Resolves when the sentence has been spoken (or was stopped). */
  speak: (text: string) => Promise<void>;
  /** Start preparing a sentence that will be spoken soon (optional). */
  prefetch?: (text: string) => void;
  /** Why the last sentence could not be spoken, if it failed. */
  speakError?: () => string;
  stopSpeaking: () => void;
  /** Speak softly, or pause, while it is not clear yet whether the student wants to interrupt. */
  hush?: (how: Hush) => void;
  /** Resolves as soon as the voice is not on hold. */
  released?: () => Promise<void>;
  /** The teacher waits for an answer: get ready to hear it. */
  expect?: () => void;
  /** Wait this long after the student's words before answering (ms): some listeners hand over half sentences. */
  turnPause: () => number;
  dispose: () => void;
}

export interface VoiceOptions {
  /** The teacher on the stage is a man. */
  man: () => boolean;
  /** Words to expect in this lesson. */
  terms: () => string[];
}

const LANG = "fa-IR";

type TokenInfo =
  | { provider: "server"; speak: string | null; listen: string | null; live: boolean; notice?: string }
  | { provider: "azure"; token: string; region: string; voice: string }
  | { provider: "browser"; notice?: string };

export async function createVoiceEngine({ man, terms }: VoiceOptions): Promise<VoiceEngine> {
  const info = (await fetch("/api/speech/token", { cache: "no-store" })
    .then((r) => r.json())
    .catch(() => ({ provider: "browser" }))) as TokenInfo;
  if (info.provider === "server") {
    // Whatever the server cannot do (no key, no credits left) is done by the browser.
    let made: Promise<VoiceEngine> | null = null;
    const browser = () => (made ??= browserEngine());
    const device = !info.speak || !info.listen ? await browser() : null;
    const speaker = info.speak ? serverSpeaker(man, browser) : null;
    let listener = info.listen ? serverListener({ live: info.live, teacherTalking: () => speaker?.isSpeaking() ?? false, terms }) : null;
    let listening = 0;

    const listen = async (l: Listener) => {
      const mine = ++listening;
      if (!listener) return (await browser()).listen(l);
      await listener.listen(l, async () => {
        listener?.stopListening();
        listener = null;
        const own = await browser();
        if (mine !== listening) return;
        l.onError(
          own.canListen
            ? "اعتبار ElevenLabs تمام شد. حالا خود مرورگر گوش می‌دهد؛ لطفاً دوباره بگویید."
            : "اعتبار ElevenLabs تمام شد. سوال خود را بنویسید.",
        );
        if (own.canListen) await own.listen(l);
      });
    };

    return {
      kind: "server",
      canListen: listener ? true : device!.canListen,
      canSpeak: speaker ? true : device!.canSpeak,
      listen,
      stopListening() {
        listening++;
        listener?.stopListening();
        void made?.then((b) => b.stopListening());
      },
      turnPause: () => (listener ? 0 : 900),
      speak: (t) => (speaker ? speaker.speak(t) : device!.speak(t)),
      prefetch: speaker?.prefetch,
      speakError: speaker ? speaker.lastError : () => (device!.canSpeak ? "" : (info.notice ?? "")),
      hush: speaker?.hush,
      released: speaker?.released,
      expect: () => listener?.expect(),
      stopSpeaking: () => (speaker ?? device!).stopSpeaking(),
      dispose() {
        listening++;
        speaker?.stopSpeaking();
        listener?.stopListening();
        void made?.then((b) => b.dispose());
      },
    };
  }
  if (info.provider === "azure") {
    try {
      return await azureEngine(info.token, info.region, man() ? "fa-IR-FaridNeural" : info.voice);
    } catch (err) {
      console.error("[voice] Azure failed, using the browser voice", err);
    }
  }
  const browser = await browserEngine();
  return { ...browser, speakError: () => (!browser.canSpeak && "notice" in info && info.notice) || "" };
}

/* ---------------- browser ---------------- */

type Recognition = {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((e: { resultIndex: number; results: ArrayLike<{ isFinal: boolean; 0: { transcript: string } }> }) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
};

async function persianVoice(): Promise<SpeechSynthesisVoice | null> {
  if (typeof speechSynthesis === "undefined") return null;
  const pick = () => {
    const voices = speechSynthesis.getVoices();
    return (
      voices.find((v) => /^fa/i.test(v.lang) && /natural|online|neural/i.test(v.name)) ??
      voices.find((v) => /^fa/i.test(v.lang)) ??
      voices.find((v) => /^prs|^ps/i.test(v.lang)) ??
      null
    );
  };
  if (speechSynthesis.getVoices().length) return pick();
  // Voices load late in some browsers.
  await new Promise<void>((resolve) => {
    const t = setTimeout(resolve, 1500);
    speechSynthesis.addEventListener("voiceschanged", () => (clearTimeout(t), resolve()), { once: true });
  });
  return pick();
}

async function browserEngine(): Promise<VoiceEngine> {
  const w = window as unknown as { SpeechRecognition?: new () => Recognition; webkitSpeechRecognition?: new () => Recognition };
  const SR = w.SpeechRecognition ?? w.webkitSpeechRecognition;
  const voice = await persianVoice();
  let rec: Recognition | null = null;
  let active = false;
  let pending: (() => void)[] = [];

  const stopSpeaking = () => {
    if (typeof speechSynthesis !== "undefined") speechSynthesis.cancel();
    const done = pending;
    pending = [];
    done.forEach((f) => f());
  };

  return {
    kind: "browser",
    turnPause: () => 900,
    canListen: Boolean(SR),
    canSpeak: Boolean(voice),
    async listen(l) {
      if (!SR) return;
      active = true;
      const start = () => {
        rec = new SR();
        rec.lang = LANG;
        rec.continuous = true;
        rec.interimResults = true;
        rec.onresult = (e) => {
          let interim = "";
          for (let i = e.resultIndex; i < e.results.length; i++) {
            const r = e.results[i];
            if (r.isFinal) l.onFinal(r[0].transcript);
            else interim += r[0].transcript;
          }
          l.onPartial(interim);
        };
        rec.onerror = (e) => {
          if (e.error === "not-allowed" || e.error === "service-not-allowed") {
            active = false;
            l.onError("اجازه استفاده از میکروفون داده نشد.", true);
          } else if (e.error === "network") {
            l.onError("شناختن صدا به انترنت نیاز دارد.");
          }
        };
        // Browsers stop listening after a while; keep going while the lesson is on.
        rec.onend = () => {
          if (active) setTimeout(() => active && start(), 250);
        };
        try {
          rec.start();
        } catch {
          // already started
        }
      };
      start();
    },
    stopListening() {
      active = false;
      rec?.abort();
      rec = null;
    },
    speak(text) {
      if (!voice) {
        // No Persian voice on this device: show each sentence for as long as it takes to read.
        return new Promise<void>((resolve) => {
          const done = () => {
            clearTimeout(t);
            pending = pending.filter((f) => f !== done);
            mouth.stop();
            resolve();
          };
          const t = setTimeout(done, readingTime(text));
          pending.push(done);
          mouth.followText(text);
        });
      }
      return new Promise<void>((resolve) => {
        const u = new SpeechSynthesisUtterance(text);
        u.voice = voice;
        u.lang = voice.lang;
        u.rate = 0.95;
        const done = () => {
          pending = pending.filter((f) => f !== done);
          mouth.stop();
          resolve();
        };
        pending.push(done);
        u.onstart = () => mouth.followText(text);
        u.onboundary = (e) => mouth.seek(e.charIndex);
        u.onend = done;
        u.onerror = done;
        speechSynthesis.speak(u);
      });
    },
    stopSpeaking,
    dispose() {
      active = false;
      rec?.abort();
      stopSpeaking();
    },
  };
}

/* ---------------- Azure ---------------- */

async function azureEngine(token: string, region: string, voiceName: string): Promise<VoiceEngine> {
  const sdk = await import("microsoft-cognitiveservices-speech-sdk");
  const config = sdk.SpeechConfig.fromAuthorizationToken(token, region);
  config.speechRecognitionLanguage = LANG;
  config.speechSynthesisVoiceName = voiceName;

  let recognizer: InstanceType<typeof sdk.SpeechRecognizer> | null = null;
  let current: { player: InstanceType<typeof sdk.SpeakerAudioDestination>; done: () => void } | null = null;

  // Tokens last 10 minutes; renew every 8.
  const refresh = setInterval(
    async () => {
      const info = (await fetch("/api/speech/token", { cache: "no-store" })
        .then((r) => r.json())
        .catch(() => null)) as TokenInfo | null;
      if (info?.provider !== "azure") return;
      config.authorizationToken = info.token;
      if (recognizer) recognizer.authorizationToken = info.token;
    },
    8 * 60 * 1000,
  );

  const stopSpeaking = () => {
    const c = current;
    current = null;
    if (!c) return;
    try {
      c.player.pause();
      c.player.close();
    } catch {
      // already closed
    }
    c.done();
  };

  return {
    kind: "azure",
    turnPause: () => 700,
    canListen: true,
    canSpeak: true,
    async listen(l) {
      recognizer = new sdk.SpeechRecognizer(config, sdk.AudioConfig.fromDefaultMicrophoneInput());
      recognizer.recognizing = (_s, e) => l.onPartial(e.result.text);
      recognizer.recognized = (_s, e) => {
        if (e.result.reason === sdk.ResultReason.RecognizedSpeech && e.result.text) l.onFinal(e.result.text);
      };
      recognizer.canceled = (_s, e) => {
        if (e.reason === sdk.CancellationReason.Error) l.onError("صدا شنیده نشد. میکروفون یا انترنت را بررسی کنید.");
      };
      await new Promise<void>((resolve, reject) =>
        recognizer!.startContinuousRecognitionAsync(resolve, (e) => reject(new Error(e))),
      );
    },
    stopListening() {
      const r = recognizer;
      recognizer = null;
      r?.stopContinuousRecognitionAsync(
        () => r.close(),
        () => r.close(),
      );
    },
    speak(text) {
      return new Promise<void>((resolve) => {
        const player = new sdk.SpeakerAudioDestination();
        let finished = false;
        const done = () => {
          if (finished) return;
          finished = true;
          if (current?.player === player) current = null;
          mouth.stop();
          resolve();
        };
        player.onAudioEnd = done;
        current = { player, done };
        player.onAudioStart = () => mouth.followText(text);
        const synth = new sdk.SpeechSynthesizer(config, sdk.AudioConfig.fromSpeakerOutput(player));
        synth.speakTextAsync(
          text,
          (result) => {
            synth.close();
            if (result.reason !== sdk.ResultReason.SynthesizingAudioCompleted) done();
          },
          () => {
            synth.close();
            done();
          },
        );
      });
    },
    stopSpeaking,
    dispose() {
      clearInterval(refresh);
      stopSpeaking();
      const r = recognizer;
      recognizer = null;
      r?.stopContinuousRecognitionAsync(
        () => r.close(),
        () => r.close(),
      );
    },
  };
}
