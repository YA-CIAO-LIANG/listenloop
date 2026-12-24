import { describe, expect, it } from "vitest";
import { DEFAULT_PASS_RULES, type PassRules } from "@/lib/pass-rules";
import { practiceTarget } from "@/lib/practice-target";

const custom: PassRules = {
  dictationMin: 0.7,
  shadowingMin: 0.8,
  day7: { kind: "score", min: 0.9 },
};

describe("practiceTarget (D272)", () => {
  it("shadowing days show the coverage threshold", () => {
    expect(practiceTarget(3, "both", DEFAULT_PASS_RULES)).toEqual({
      kind: "shadowing",
      min: 0.6,
    });
    expect(practiceTarget(2, "last", custom)).toEqual({
      kind: "shadowing",
      min: 0.8,
    });
  });

  it("days that aren't dictation under the plan are shadowing", () => {
    expect(practiceTarget(1, "last", custom).kind).toBe("shadowing");
    expect(practiceTarget(7, "none", custom)).toEqual({
      kind: "shadowing",
      min: 0.8,
    });
  });

  it("Day 1 dictation shows the minimum, with no week rule", () => {
    expect(practiceTarget(1, "both", DEFAULT_PASS_RULES)).toEqual({
      kind: "dictation",
      min: 0,
      week: null,
    });
    expect(practiceTarget(1, "both", custom)).toEqual({
      kind: "dictation",
      min: 0.7,
      week: null,
    });
  });

  it("Day 7 with Day 1 dictation: beat Day 1 by default", () => {
    expect(practiceTarget(7, "both", DEFAULT_PASS_RULES)).toEqual({
      kind: "dictation",
      min: 0,
      week: { kind: "improve" },
    });
  });

  it("Day 7 without Day 1 dictation: finishing passes by default", () => {
    expect(practiceTarget(7, "last", DEFAULT_PASS_RULES)).toEqual({
      kind: "dictation",
      min: 0,
      week: { kind: "finish" },
    });
  });

  it("a score rule applies under either plan", () => {
    for (const plan of ["both", "last"] as const) {
      expect(practiceTarget(7, plan, custom)).toEqual({
        kind: "dictation",
        min: 0.7,
        week: { kind: "score", min: 0.9 },
      });
    }
  });
});
