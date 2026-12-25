import { describe, expect, it } from "vitest";
import {
  DEFAULT_HANDOUT_PREFS,
  parseHandoutPrefs,
  serializeHandoutPrefs,
} from "@/lib/handout-prefs";

describe("handout prefs (D306)", () => {
  it("round-trips the layout and the hidden parts", () => {
    const prefs = {
      layout: "bySentence" as const,
      fields: { ...DEFAULT_HANDOUT_PREFS.fields, zh: false, ipa: false },
    };
    const saved = serializeHandoutPrefs(prefs);
    expect(saved).toBe('{"layout":1,"hidden":[0,6]}');
    expect(parseHandoutPrefs(saved)).toEqual(prefs);
  });

  it("falls back to the default when missing or broken", () => {
    expect(parseHandoutPrefs(null)).toEqual(DEFAULT_HANDOUT_PREFS);
    expect(parseHandoutPrefs("{bad")).toEqual(DEFAULT_HANDOUT_PREFS);
    expect(parseHandoutPrefs('{"layout":9}').layout).toBe("sections");
  });
});
