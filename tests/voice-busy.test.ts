import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { synthesize, VoiceError, voiceNow } from "@/lib/server/voice";

const busy = () =>
  Response.json({ detail: { message: "Too many concurrent requests. Your current subscription is associated with a maximum of 2" } }, { status: 429 });

describe("a busy voice service", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.stubEnv("ELEVENLABS_API_KEY", "test");
    vi.spyOn(console, "error").mockImplementation(() => {});
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("waits for a free place and then speaks the sentence", async () => {
    const calls = vi.fn().mockResolvedValueOnce(busy()).mockResolvedValueOnce(busy()).mockResolvedValue(new Response("mp3"));
    vi.stubGlobal("fetch", calls);
    const voice = synthesize("سلام");
    await vi.runAllTimersAsync();
    expect(await (await voice).text()).toBe("mp3");
    expect(calls).toHaveBeenCalledTimes(3);
  });

  it("gives up in the end, and says it is busy instead of blaming the plan", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => busy()));
    const voice = synthesize("سلام").catch((e: Error) => e.message);
    await vi.runAllTimersAsync();
    expect(await voice).toContain("مصروف");
  });

  it("says when the credits are used up, and lets the browser do the work", async () => {
    vi.useRealTimers();
    const calls = vi.fn(async (url: string) =>
      url.endsWith("/user/subscription")
        ? Response.json({ detail: { message: "missing permission user_read" } }, { status: 401 })
        : Response.json({ detail: { message: "This request exceeds your quota of 10000. You have 0 credits remaining." } }, { status: 401 }),
    );
    vi.stubGlobal("fetch", calls);
    expect(await voiceNow()).toMatchObject({ speak: "elevenlabs", live: true });
    const problem = await synthesize("سلام").catch((e: VoiceError) => e);
    expect(problem).toBeInstanceOf(VoiceError);
    expect((problem as VoiceError).noCredit).toBe(true);
    expect((problem as VoiceError).message).toContain("اعتبار");
    expect(await voiceNow()).toMatchObject({ speak: null, listen: null, live: false });
    // Groq does not need ElevenLabs credits.
    vi.stubEnv("GROQ_API_KEY", "test");
    expect(await voiceNow()).toMatchObject({ speak: null, listen: "groq", live: false });
  });
});
