import type { CycleDay } from "./cycle";
import { isDictationDay, type DictationPlan } from "./dictation-plan";
import type { PassRules } from "./pass-rules";

/**
 * What passes the week, as shown on Day 7's dictation (D92, D260):
 * - improve: beat Day 1's accuracy (only when Day 1 was dictation too);
 * - score: reach `min`;
 * - finish: finishing Day 7 is enough ("improve" with no Day 1 to beat).
 */
export type WeekTarget =
  { kind: "improve" } | { kind: "score"; min: number } | { kind: "finish" };

/**
 * The target a practice day shows while practicing (D272), from the
 * practice's own rules and dictation plan:
 * - shadowing: each sentence counts as read at `min` coverage or more;
 * - dictation: the day finishes at `min` accuracy (0 = every sentence
 *   answered); on Day 7, `week` is the rule that passes the week.
 */
export type PracticeTarget =
  | { kind: "shadowing"; min: number }
  | { kind: "dictation"; min: number; week: WeekTarget | null };

export function practiceTarget(
  day: CycleDay,
  plan: DictationPlan,
  rules: PassRules,
): PracticeTarget {
  if (!isDictationDay(day, plan)) {
    return { kind: "shadowing", min: rules.shadowingMin };
  }
  return {
    kind: "dictation",
    min: rules.dictationMin,
    week: day === 7 ? weekTarget(plan, rules) : null,
  };
}

function weekTarget(plan: DictationPlan, rules: PassRules): WeekTarget {
  if (rules.day7.kind === "score") {
    return { kind: "score", min: rules.day7.min };
  }
  // Mirrors passesWeek: without a Day 1 dictation there's nothing to beat.
  return isDictationDay(1, plan) ? { kind: "improve" } : { kind: "finish" };
}
