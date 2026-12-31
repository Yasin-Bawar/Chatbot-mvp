import { afterEach, describe, expect, it, vi } from "vitest";
import { apiKey, keyKind } from "@/lib/server/anthropic";
import { onlyWords } from "@/lib/server/voice";

afterEach(() => vi.unstubAllEnvs());

describe("ANTHROPIC_API_KEY", () => {
  it("ignores what often comes along when pasting", () => {
    for (const pasted of ['"sk-ant-api03-x"', " sk-ant-api03-x\n", "ANTHROPIC_API_KEY=sk-ant-api03-x", "ANTHROPIC_API_KEY='sk-ant-api03-x'"]) {
      vi.stubEnv("ANTHROPIC_API_KEY", pasted);
      expect(apiKey()).toBe("sk-ant-api03-x");
    }
  });

  it("says what is wrong without showing the key", () => {
    expect(keyKind("sk-ant-api03-SECRET")).toBe("looks like an API key");
    for (const cut of ["-ant-api03-SECRET", "ant-api03-SECRET", "k-ant-api03-SECRET", "api03-SECRET"]) expect(keyKind(cut)).toContain("first letters are missing");
    expect(keyKind("sk-ant-oat01-SECRET")).toContain("login token");
    expect(keyKind("sk-proj-SECRET")).toContain("another company");
    expect(keyKind("SECRET")).not.toContain("SECRET");
  });
});

describe("speech to text", () => {
  it("keeps only the words that were said", () => {
    expect(onlyWords("[دیگر گوینده] سلام (خنده) استاد")).toBe("سلام استاد");
    expect(onlyWords("[هم پوشانی گوینده ها]")).toBe("");
  });
});
