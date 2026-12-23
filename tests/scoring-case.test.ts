import { describe, expect, it } from "vitest";
import { missedPieces } from "@/lib/custom-practice/marks";
import { scoreDictation } from "@/lib/scoring/dictation";
import { scoreShadowing } from "@/lib/scoring/shadowing";
import { wordDiff } from "@/lib/scoring/word-diff";

// Capital letters are never a mistake (Joe, 2026-12-21): a lowercase
// sentence start, "i", or a lowercase name scores and shows as right.
describe("letter case", () => {
  const reference = "When I was a lonely child, Taipei felt big.";
  const answer = "when i was a lonely child taipei felt big";

  it("doesn't lower the dictation score", () => {
    expect(scoreDictation(reference, answer).accuracy).toBe(1);
  });

  it("doesn't mark a word wrong in the answer or the reference", () => {
    const diff = wordDiff(reference, answer);
    expect(diff.answer.every((word) => word.ok)).toBe(true);
    expect(diff.reference.every((word) => word.ok)).toBe(true);
    expect(missedPieces(reference, answer).size).toBe(0);
  });

  it("doesn't lower shadowing coverage", () => {
    expect(scoreShadowing(reference, answer.toUpperCase()).coverage).toBe(1);
  });
});
