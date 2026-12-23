import { describe, expect, it } from "vitest";
import {
  CYCLE_DAYS,
  settleWeek,
  startNextWeek,
  weekComparison,
  type CycleDay,
} from "@/lib/cycle";
import {
  canChangePlan,
  dictationPlanOf,
  isDictationDay,
  weekPlanOf,
  withPlan,
  type DictationPlan,
} from "@/lib/dictation-plan";
import { startDictation, submitAnswer } from "@/lib/dictation";
import { passesWeek, DEFAULT_PASS_RULES } from "@/lib/pass-rules";
import { createProgress, parseProgress, type Progress } from "@/lib/progress";
import { startShadowing, submitShadowing } from "@/lib/shadowing";
import type { Sentence } from "@/lib/videos";

const SENTENCES: Sentence[] = [
  { i: 0, start: 0, end: 1, en: "Go home.", zh: "回家。" },
  { i: 1, start: 1, end: 2, en: "We moved.", zh: "我們搬家了。" },
];

const dateOf = (day: CycleDay) => `2026-12-${String(day).padStart(2, "0")}`;

/** Runs a whole week under `plan`: shadowing done, dictation with `answers`. */
function runWeek(
  plan: DictationPlan,
  answers: { 1?: string[]; 7?: string[] } = {},
  start: Progress | null = null,
): Progress {
  let progress = start;
  for (const day of CYCLE_DAYS) {
    const today = dateOf(day);
    if (isDictationDay(day, plan)) {
      progress = startDictation(
        progress,
        "sintel",
        day as 1 | 7,
        SENTENCES.length,
        today,
        undefined,
        plan,
      );
      const list = answers[day as 1 | 7] ?? SENTENCES.map((s) => s.en);
      list.forEach((answer, i) => {
        progress = submitAnswer(
          progress!,
          day as 1 | 7,
          i,
          answer,
          SENTENCES,
          today,
        );
      });
    } else {
      progress = startShadowing(
        progress,
        "sintel",
        day,
        SENTENCES.length,
        today,
        undefined,
        plan,
      );
      SENTENCES.forEach((_, i) => {
        progress = submitShadowing(progress!, day, i, { coverage: 1 }, today);
      });
    }
  }
  return progress!;
}

describe("dictationPlanOf", () => {
  it("defaults new practices to Day 7 only", () => {
    expect(dictationPlanOf(null)).toBe("last");
    expect(dictationPlanOf(null, "none")).toBe("none");
  });

  it("keeps progress from before plans on Day 1 and Day 7", () => {
    expect(dictationPlanOf(createProgress("sintel", "2026-12-01"))).toBe(
      "both",
    );
  });

  it("uses the practice's own plan over the preferred one", () => {
    const progress = createProgress("sintel", "2026-12-01", "none");
    expect(dictationPlanOf(progress, "both")).toBe("none");
  });
});

describe("isDictationDay", () => {
  it.each<[DictationPlan, CycleDay[]]>([
    ["both", [1, 7]],
    ["last", [7]],
    ["none", []],
  ])("%s dictates %j", (plan, days) => {
    expect(CYCLE_DAYS.filter((day) => isDictationDay(day, plan))).toEqual(days);
  });
});

describe("passesWeek without Day 1", () => {
  it("passes a week with no dictation", () => {
    expect(passesWeek(null, null, DEFAULT_PASS_RULES)).toBe(true);
  });

  it("passes Day 7 only on finishing, by default", () => {
    expect(passesWeek(null, 0.1, DEFAULT_PASS_RULES)).toBe(true);
  });

  it("needs the score when the rule is a score", () => {
    const rules = { ...DEFAULT_PASS_RULES, day7: { kind: "score", min: 0.8 } };
    expect(passesWeek(null, 0.79, rules as typeof DEFAULT_PASS_RULES)).toBe(
      false,
    );
    expect(passesWeek(null, 0.8, rules as typeof DEFAULT_PASS_RULES)).toBe(
      true,
    );
  });
});

describe("a whole week under each plan", () => {
  it("both: compares Day 1 and Day 7, as before", () => {
    const progress = runWeek("both", {
      1: ["go", "we"],
      7: ["Go home.", "We moved."],
    });
    expect(progress.status).toBe("passed");
    expect(progress.days[1]?.answers).toBeDefined();
    expect(weekComparison(SENTENCES, progress)).not.toBeNull();
    expect(progress.history[0]).toMatchObject({
      day1Score: expect.any(Number),
      day7Score: 1,
      passed: true,
      dictation: "both",
    });
  });

  it("both: no improvement repeats the week", () => {
    const progress = runWeek("both", {
      1: ["Go home.", "We moved."],
      7: ["go", "we"],
    });
    expect(progress.status).toBe("repeat");
  });

  it("last: Day 1 is shadowing and Day 7 passes on finishing", () => {
    const progress = runWeek("last", { 7: ["go", "we"] });
    expect(progress.days[1]?.sentences).toHaveLength(2);
    expect(progress.days[1]?.answers).toBeUndefined();
    expect(progress.status).toBe("passed");
    expect(weekComparison(SENTENCES, progress)).toBeNull();
    expect(progress.history[0].day1Score).toBeUndefined();
    expect(progress.history[0].day7Score).toBeLessThan(1);
  });

  it("last: a score rule needs Day 7 to reach it", () => {
    const start: Progress = {
      ...createProgress("sintel", dateOf(1), "last"),
      rules: { ...DEFAULT_PASS_RULES, day7: { kind: "score", min: 0.8 } },
    };
    expect(runWeek("last", { 7: ["go", "we"] }, start).status).toBe("repeat");
    expect(runWeek("last", {}, start).status).toBe("passed");
  });

  it("none: seven days of shadowing pass the week", () => {
    const progress = runWeek("none");
    expect(CYCLE_DAYS.every((d) => progress.days[d]?.sentences)).toBe(true);
    expect(progress.status).toBe("passed");
    expect(progress.history[0]).toEqual({
      week: 1,
      startedAt: dateOf(1),
      passed: true,
      dictation: "none",
    });
    // What's saved reads back.
    expect(parseProgress(JSON.parse(JSON.stringify(progress)))).toEqual(
      progress,
    );
  });

  it("legacy progress without a plan still needs Day 1 dictation", () => {
    const legacy = createProgress("sintel", dateOf(1));
    const progress = runWeek("both", {}, legacy);
    expect(progress.dictation).toBeUndefined();
    expect(progress.history[0].dictation).toBeUndefined();
    expect(weekPlanOf(progress, 1)).toBe("both");
  });
});

describe("changing the plan", () => {
  it("is allowed until a day of the week is done", () => {
    const fresh = startShadowing(null, "sintel", 1, 2, dateOf(1), 1, "last");
    expect(canChangePlan(null)).toBe(true);
    expect(canChangePlan(fresh)).toBe(true);
    const changed = withPlan(fresh, "both");
    expect(changed.dictation).toBe("both");
    // The half-started shadowing day is dropped; Day 1 starts as dictation.
    expect(changed.days).toEqual({});
    expect(changed.materialVersion).toBe(1);

    const doneDay1 = runWeek("none").days[1]!;
    const started = { ...fresh, days: { 1: doneDay1 } };
    expect(canChangePlan(started)).toBe(false);
    expect(withPlan(started, "both")).toBe(started);
  });

  it("opens again when a week is repeated", () => {
    const repeat = runWeek("both", {
      1: ["Go home.", "We moved."],
      7: ["go", "we"],
    });
    expect(canChangePlan(repeat)).toBe(false);
    const next = startNextWeek(repeat, "2026-12-08");
    expect(canChangePlan(next)).toBe(true);
    expect(withPlan(next, "none").dictation).toBe("none");
    expect(weekPlanOf(next, 1)).toBe("both");
  });

  it("settles nothing before Day 7 is done", () => {
    const progress = createProgress("sintel", dateOf(1), "none");
    expect(() => settleWeek(progress)).toThrow();
  });
});
