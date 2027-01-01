"use client";

import { base64, join, RATE } from "./pcm";

/**
 * Live listening with ElevenLabs Scribe: the sound goes straight from the
 * browser to ElevenLabs while the student talks, so the words are ready about
 * 0.1 s after the last one. The browser only gets a one-time pass
 * (/api/speech/listen); the key stays on the server.
 *
 * ElevenLabs closes a connection that is quiet for 15 s. That is normal: the
 * next word opens a new one, and sound waits in line meanwhile, so nothing is lost.
 */

const MODEL = "scribe_v3_live";
const SOCKET = "wss://api.elevenlabs.io/v1/speech-to-text/realtime";
/** A pass is good for 15 minutes; do not use an almost old one. */
const PASS_MS = 12 * 60_000;
/** About 0.1 s of sound in each message. */
const PIECE = RATE / 10;

type Message = { message_type: string; text?: string; turn_probability?: number; error?: string };

/** The address of a live session. Persian is the main language; Pashto and English are also understood. */
export function sessionUrl(pass: string, terms: string[]): string {
  const q = new URLSearchParams({
    model_id: MODEL,
    language_code: "fas",
    audio_format: `pcm_${RATE}`,
    commit_strategy: "manual",
  });
  q.append("secondary_languages", "pus");
  q.append("secondary_languages", "eng");
  for (const t of terms) q.append("keyterms", t);
  q.append("token", pass);
  return `${SOCKET}?${q}`;
}

export class LiveScribe {
  private ws: WebSocket | null = null;
  private opening: Promise<boolean> | null = null;
  private pass: { value: Promise<string>; at: number } | null = null;
  /** Messages made while the connection is being opened. */
  private waiting: string[] = [];
  private sound: Int16Array[] = [];
  private size = 0;
  private hints = "";
  private results: ((text: string | null) => void)[] = [];
  private closed = false;
  private failures = 0;

  constructor(
    private readonly terms: () => string[],
    private readonly onPartial: (text: string, sure: number) => void,
  ) {}

  /** After two failures in a row the lesson uses recordings instead. */
  get works(): boolean {
    return !this.closed && this.failures < 2;
  }

  /** Opens the connection before it is needed, e.g. when the teacher has asked something. */
  warm() {
    if (this.works) void this.open();
  }

  private newPass() {
    const value = fetch("/api/speech/listen", { method: "POST" }).then(async (r) => {
      if (!r.ok) throw new Error(`no pass for live listening (${r.status})`);
      return ((await r.json()) as { token: string }).token;
    });
    value.catch(() => {}); // handled where it is used
    return { value, at: Date.now() };
  }

  private open(): Promise<boolean> {
    if (this.ws?.readyState === WebSocket.OPEN) return Promise.resolve(true);
    this.opening ??= this.connect()
      .then(
        () => true,
        (err: unknown) => {
          console.warn("[voice] live listening failed", err);
          this.failures++;
          this.drop();
          return false;
        },
      )
      .finally(() => {
        this.opening = null;
      });
    return this.opening;
  }

  private async connect() {
    const ready = this.pass && Date.now() - this.pass.at < PASS_MS ? this.pass : this.newPass();
    this.pass = null;
    const terms = this.terms();
    const pass = await ready.value;
    if (this.closed) throw new Error("the lesson is over");
    await new Promise<void>((resolve, reject) => {
      const ws = new WebSocket(sessionUrl(pass, terms));
      const timer = setTimeout(() => {
        reject(new Error("no answer"));
        ws.close();
      }, 6000);
      ws.onmessage = (e) => {
        const m = JSON.parse(String(e.data)) as Message;
        if (m.message_type === "session_started") {
          clearTimeout(timer);
          this.ws = ws;
          this.hints = terms.join("|");
          for (const text of this.waiting) ws.send(text);
          this.waiting = [];
          resolve();
        } else this.message(m, reject);
      };
      ws.onerror = () => reject(new Error("the connection was refused"));
      ws.onclose = () => {
        clearTimeout(timer);
        reject(new Error("closed"));
        if (this.ws === ws) this.drop();
      };
    });
    this.pass = this.newPass(); // for the next connection, so it opens faster
  }

  private message(m: Message, reject: (e: Error) => void) {
    if (m.message_type === "partial_transcript") this.onPartial(m.text ?? "", m.turn_probability ?? 0);
    else if (m.message_type === "committed_transcript") {
      this.failures = 0;
      this.results.shift()?.(m.text ?? "");
    }
    else if (m.error) {
      console.warn("[voice] live listening:", m.message_type, m.error);
      reject(new Error(m.message_type));
      // No credits, too busy, …: what is being said now is sent as a recording.
      if (m.message_type === "quota_exceeded") this.failures = 2;
      else if (this.ws) this.failures++;
      this.drop();
    }
  }

  /** The connection is gone: whoever waits for words gets null and uses the recording. */
  private drop() {
    const ws = this.ws;
    this.ws = null;
    this.waiting = [];
    this.sound = [];
    this.size = 0;
    const results = this.results;
    this.results = [];
    results.forEach((done) => done(null));
    if (ws && ws.readyState <= WebSocket.OPEN) ws.close();
  }

  private post(message: object) {
    const text = JSON.stringify(message);
    if (this.ws?.readyState === WebSocket.OPEN) this.ws.send(text);
    else this.waiting.push(text);
  }

  private flush(commit: boolean) {
    const sound = join(this.sound);
    this.sound = [];
    this.size = 0;
    this.post({ message_type: "input_audio_chunk", audio_base_64: base64(sound), commit, sample_rate: RATE });
  }

  /** The student starts to talk; `before` is the sound just before it was noticed. */
  begin(before: Int16Array) {
    if (!this.works) return;
    void this.open();
    const terms = this.terms();
    if (this.ws && terms.length && terms.join("|") !== this.hints) {
      this.hints = terms.join("|");
      this.post({ message_type: "update_keyterms", keyterms: terms });
    }
    this.add(before);
  }

  add(pcm: Int16Array) {
    if (!this.works || (!this.ws && !this.opening)) return;
    this.sound.push(pcm);
    this.size += pcm.length;
    if (this.size >= PIECE) this.flush(false);
  }

  /** The student stopped: everything they said, or null when live listening failed. */
  finish(): Promise<string | null> {
    if (!this.works || (!this.ws && !this.opening)) return Promise.resolve(null);
    return new Promise((resolve) => {
      // A late answer must not be taken for the next sentence, so the whole connection is given up.
      const timer = setTimeout(() => {
        this.failures++;
        this.drop();
      }, 4000);
      this.results.push((text) => {
        clearTimeout(timer);
        resolve(text);
      });
      this.flush(true);
    });
  }

  close() {
    this.closed = true;
    this.drop();
  }
}
