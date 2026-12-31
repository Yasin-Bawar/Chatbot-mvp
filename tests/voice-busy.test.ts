import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { synthesize } from "@/lib/server/voice";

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
});
