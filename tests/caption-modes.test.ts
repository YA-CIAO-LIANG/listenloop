import { describe, expect, it } from "vitest";
import {
  captionLines,
  glossParts,
  hasWords,
  parseCaptionPrefs,
  serializeCaptionPrefs,
} from "@/lib/caption-modes";
import type { WatchLine } from "@/lib/extension-watch";

const lines: WatchLine[] = [
  {
    start: 1,
    end: 3,
    en: "Before you get to the fancy ones.",
    zh: "在你學到花俏的之前。",
    vocab: [{ word: "fancy", pos: "adj.", zh: "花俏的" }],
  },
  { start: 4, end: 6, en: "Hello there.", zh: null },
];

describe("captionLines (D305)", () => {
  it("draws both lines by default", () => {
    expect(captionLines(lines, "bilingual", 10)[0]).toMatchObject({
      en: lines[0].en,
      zh: lines[0].zh,
    });
  });

  it("shows English only, or Chinese only (English where none)", () => {
    expect(captionLines(lines, "en", 10)[0].zh).toBeNull();
    const zh = captionLines(lines, "zh", 10);
    expect(zh[0]).toMatchObject({ en: null, zh: lines[0].zh });
    expect(zh[1]).toMatchObject({ en: "Hello there.", zh: null });
  });

  it("glosses a line's words, and explains them", () => {
    const words = captionLines(lines, "words", 10);
    expect(words[0].zh).toBeNull();
    expect(words[0].parts).toContainEqual({ text: "fancy", gloss: "花俏的" });
    expect(words[1].parts).toBeUndefined();
    const explain = captionLines(lines, "explain", 10);
    expect(explain[0].notes).toEqual([
      { word: "fancy", pos: "adj.", zh: "花俏的" },
    ]);
    expect(explain[0].zh).toBe(lines[0].zh);
    expect(explain[1].notes).toBeUndefined();
  });

  it("draws nothing when off, and at most `max` lines", () => {
    expect(captionLines(lines, "off", 10)).toEqual([]);
    expect(captionLines(lines, "bilingual", 1)).toHaveLength(1);
  });

  it("knows whether any line has words", () => {
    expect(hasWords(lines)).toBe(true);
    expect(hasWords([lines[1]])).toBe(false);
  });
});

describe("glossParts", () => {
  it("joins back to the line, whole words only, case ignored", () => {
    const en = "Give up? Never give up, giver.";
    const parts = glossParts(en, [
      { word: "give", zh: "給" },
      { word: "give up", zh: "放棄" },
    ]);
    expect(parts.map((part) => part.text).join("")).toBe(en);
    // The longer phrase wins; each word once; "giver" isn't "give".
    expect(parts.filter((part) => part.gloss)).toEqual([
      { text: "Give up", gloss: "放棄" },
      { text: "give", gloss: "給" },
    ]);
  });

  it("leaves a line without its words as one part", () => {
    expect(glossParts("Hello.", [{ word: "fancy", zh: "花俏的" }])).toEqual([
      { text: "Hello.", gloss: null },
    ]);
  });
});

describe("parseCaptionPrefs", () => {
  it("reads a saved choice, fixing what's broken", () => {
    expect(parseCaptionPrefs('{"mode":"words","size":"large"}')).toEqual({
      mode: "words",
      size: "large",
    });
    expect(parseCaptionPrefs('{"mode":"x","size":9}')).toEqual({
      mode: "bilingual",
      size: "medium",
    });
    expect(parseCaptionPrefs("{bad")).toEqual({
      mode: "bilingual",
      size: "medium",
    });
  });

  it("saves each value as its place in the list, and reads it back", () => {
    const saved = serializeCaptionPrefs({ mode: "explain", size: "small" });
    expect(saved).toBe('{"mode":4,"size":0}');
    expect(parseCaptionPrefs(saved)).toEqual({
      mode: "explain",
      size: "small",
    });
    expect(parseCaptionPrefs('{"mode":99,"size":-1}')).toEqual({
      mode: "bilingual",
      size: "medium",
    });
  });

  it("keeps the old switch's off (D300)", () => {
    expect(parseCaptionPrefs(null, "off").mode).toBe("off");
    expect(parseCaptionPrefs(null, "on").mode).toBe("bilingual");
  });
});
