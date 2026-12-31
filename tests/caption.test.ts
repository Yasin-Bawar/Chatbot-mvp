import { describe, expect, it } from "vitest";
import { pieceAt, splitCaption } from "@/lib/voice/caption";

const letters = (s: string) => s.length;

describe("one-line captions", () => {
  it("keeps a short sentence whole", () => {
    expect(splitCaption("سلام! خوش آمدی.", 40, letters)).toEqual(["سلام! خوش آمدی."]);
  });

  it("cuts a long sentence into lines that fit, without losing words", () => {
    const text = "ما دو عدد می‌خواهیم که ضرب‌شان شش و جمع‌شان منفی پنج شود و بعد آن را روی تخته می‌نویسیم";
    const pieces = splitCaption(text, 30, letters);
    expect(pieces.length).toBeGreaterThan(2);
    for (const p of pieces) expect(p.length).toBeLessThanOrEqual(30);
    expect(pieces.join(" ")).toBe(text);
  });

  it("follows the voice", () => {
    const pieces = ["aaaa", "bbbb"];
    expect([0, 0.4, 0.6, 1].map((p) => pieceAt(pieces, p))).toEqual([0, 0, 1, 1]);
  });
});
