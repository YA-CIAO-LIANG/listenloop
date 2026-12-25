import { describe, expect, it } from "vitest";
import { isEnglishLine } from "@/lib/line-language";

/** Which transcript lines are practiced in a bilingual video (D301). */
describe("isEnglishLine", () => {
  it("keeps English, short lines, and sound labels", () => {
    expect(isEnglishLine("So how does sleep work?")).toBe(true);
    expect(isEnglishLine("Okay!")).toBe(true);
    expect(isEnglishLine("[Music]")).toBe(true);
    expect(isEnglishLine("Café au lait, please.")).toBe(true);
    expect(isEnglishLine("José and María went home")).toBe(true);
  });

  it("finds Chinese, Japanese, Korean, and Russian", () => {
    expect(isEnglishLine("今天我們來學英文")).toBe(false);
    expect(isEnglishLine("これはペンです")).toBe(false);
    expect(isEnglishLine("안녕하세요 여러분")).toBe(false);
    expect(isEnglishLine("Привет, как дела?")).toBe(false);
    // A Chinese line with an English word in it is still Chinese.
    expect(isEnglishLine("這個字叫做 apple")).toBe(false);
  });

  it("finds Spanish, French, and German lines", () => {
    expect(isEnglishLine("¿Cómo estás hoy, mi amigo?")).toBe(false);
    expect(isEnglishLine("Je suis très content de vous voir")).toBe(false);
    expect(isEnglishLine("Ich möchte ein Brötchen kaufen")).toBe(false);
  });
});
