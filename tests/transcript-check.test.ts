import { describe, expect, it } from "vitest";
import { garbledLines, isGarbledLine } from "@/lib/transcript-check";

/** Garbled transcript lines aren't made into a practice (D302). */
describe("isGarbledLine", () => {
  it("passes ordinary lines, numbers, and sound marks", () => {
    expect(isGarbledLine("So how does sleep work?")).toBe(false);
    expect(isGarbledLine("1, 2, 3, 4 — go!")).toBe(false);
    expect(isGarbledLine("[Music]")).toBe(false);
    expect(isGarbledLine("♪ ♪ ♪")).toBe(false);
    expect(isGarbledLine("Café, naïve, résumé.")).toBe(false);
    expect(isGarbledLine("今天我們來學英文")).toBe(false);
  });

  it("finds broken characters, mojibake, and symbol soup", () => {
    expect(isGarbledLine("It\uFFFDs a good day")).toBe(true);
    expect(isGarbledLine("Itâ€™s a good day")).toBe(true);
    expect(isGarbledLine("CafÃ© au lait")).toBe(true);
    expect(isGarbledLine("Hello\u0007 there")).toBe(true);
    expect(isGarbledLine("#$%^&*()_+|~=`{}[]")).toBe(true);
  });

  it("numbers the garbled lines from 1", () => {
    expect(garbledLines(["Fine.", "Itâ€™s", "Also fine."])).toEqual([2]);
  });
});
