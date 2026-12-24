import { describe, expect, it } from "vitest";
import { DEFAULT_PASS_RULES } from "@/lib/pass-rules";
import { createProgress } from "@/lib/progress";
import {
  averageCoverage,
  emptySentenceRecords,
  nextUnfinished,
  recordAttempt,
  startShadowing,
  submitShadowing,
  type SentenceRecords,
} from "@/lib/shadowing";

const today = "2026-10-28";

describe("recordAttempt", () => {
  const empty = emptySentenceRecords(2);

  it("marks a sentence done at 60% coverage or more by default (D92)", () => {
    expect(recordAttempt(empty, 0, { coverage: 0.6 })[0]).toEqual({
      done: true,
      coverage: 0.6,
    });
  });

  it("keeps a sentence open below 60%, remembering the coverage", () => {
    expect(recordAttempt(empty, 0, { coverage: 0.59 })[0]).toEqual({
      done: false,
      coverage: 0.59,
    });
  });

  it("uses the practice's own minimum when given (D92)", () => {
    const rules = { ...DEFAULT_PASS_RULES, shadowingMin: 0.8 };
    expect(recordAttempt(empty, 0, { coverage: 0.7 }, rules)[0].done).toBe(
      false,
    );
    expect(recordAttempt(empty, 0, { coverage: 0.8 }, rules)[0].done).toBe(
      true,
    );
  });

  it("keeps the best coverage and never undoes a done sentence", () => {
    let records = recordAttempt(empty, 0, { coverage: 0.9 });
    records = recordAttempt(records, 0, { coverage: 0.4 });
    expect(records[0]).toEqual({ done: true, coverage: 0.9 });
  });

  it("can be retried until it passes", () => {
    let records = recordAttempt(empty, 1, { coverage: 0.3 });
    records = recordAttempt(records, 1, { coverage: 0.5 });
    expect(records[1].done).toBe(false);
    records = recordAttempt(records, 1, { coverage: 0.8 });
    expect(records[1]).toEqual({ done: true, coverage: 0.8 });
  });

  it("marks a sentence done by hand without inventing a coverage", () => {
    expect(recordAttempt(empty, 0, { manual: true })[0]).toEqual({
      done: true,
      coverage: null,
    });
  });

  it("returns the same list when nothing changes", () => {
    const done = recordAttempt(empty, 0, { coverage: 1 });
    expect(recordAttempt(done, 0, { coverage: 0.5 })).toBe(done);
    expect(recordAttempt(done, 0, { manual: true })).toBe(done);
    expect(recordAttempt(empty, 9, { coverage: 1 })).toBe(empty);
  });
});

describe("nextUnfinished and averageCoverage", () => {
  it("finds the next sentence to read", () => {
    let records: SentenceRecords = emptySentenceRecords(3);
    expect(nextUnfinished(records)).toBe(0);
    records = recordAttempt(records, 0, { coverage: 1 });
    expect(nextUnfinished(records)).toBe(1);
  });

  it("averages recognized coverage and ignores manual sentences", () => {
    let records: SentenceRecords = emptySentenceRecords(3);
    records = recordAttempt(records, 0, { coverage: 0.8 });
    records = recordAttempt(records, 1, { coverage: 1 });
    records = recordAttempt(records, 2, { manual: true });
    expect(averageCoverage(records)).toBeCloseTo(0.9);
    expect(averageCoverage(emptySentenceRecords(2))).toBeNull();
  });
});

describe("official shadowing run", () => {
  it("starts a day with one open record per sentence", () => {
    const progress = startShadowing(null, "sintel", 2, 2, today);
    expect(progress.days[2]).toEqual({
      done: false,
      sentences: [
        { done: false, coverage: null },
        { done: false, coverage: null },
      ],
    });
    expect(startShadowing(progress, "sintel", 2, 2, today)).toBe(progress);
  });

  it("leaves other days untouched", () => {
    const base = createProgress("sintel", "2026-10-27");
    base.days[1] = { done: true, date: "2026-10-27", score: 0.6 };
    expect(startShadowing(base, "sintel", 3, 2, today).days[1]).toEqual(
      base.days[1],
    );
  });

  it("finishes the day with a date once every sentence is done", () => {
    let progress = startShadowing(null, "sintel", 2, 2, today);
    progress = submitShadowing(progress, 2, 0, { coverage: 0.9 }, today);
    expect(progress.days[2]?.done).toBe(false);
    progress = submitShadowing(progress, 2, 1, { manual: true }, today);
    expect(progress.days[2]).toEqual({
      done: true,
      date: today,
      sentences: [
        { done: true, coverage: 0.9 },
        { done: true, coverage: null },
      ],
    });
  });

  it("never changes a finished day", () => {
    let progress = startShadowing(null, "sintel", 2, 1, today);
    progress = submitShadowing(progress, 2, 0, { coverage: 0.75 }, today);
    expect(submitShadowing(progress, 2, 0, { coverage: 1 }, today)).toBe(
      progress,
    );
  });
});

describe("reading a done sentence again (D273)", () => {
  it("raises the stored coverage on a better try while the day is open", () => {
    let progress = startShadowing(null, "sintel", 2, 2, today);
    progress = submitShadowing(progress, 2, 0, { coverage: 0.7 }, today);
    progress = submitShadowing(progress, 2, 0, { coverage: 0.9 }, today);
    expect(progress.days[2]?.sentences?.[0]).toEqual({
      done: true,
      coverage: 0.9,
    });
    expect(progress.days[2]?.done).toBe(false);
  });

  it("never un-passes a sentence or lowers its coverage on a worse try", () => {
    let progress = startShadowing(null, "sintel", 2, 2, today);
    progress = submitShadowing(progress, 2, 0, { coverage: 0.9 }, today);
    const after = submitShadowing(progress, 2, 0, { coverage: 0.1 }, today);
    expect(after).toBe(progress);
    // "I said it" or skipping can't change a done sentence either.
    expect(submitShadowing(progress, 2, 0, { manual: true }, today)).toBe(
      progress,
    );
    expect(submitShadowing(progress, 2, 0, { skipped: true }, today)).toBe(
      progress,
    );
  });
});
