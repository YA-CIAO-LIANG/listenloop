import type { CycleDay } from "./cycle";
import type { Progress } from "./progress";

/**
 * Which days of a week are dictation (DPLAN). Days without dictation are
 * shadowing, so every day still has something to do and a way to finish.
 * - "none": no dictation; all seven days are shadowing.
 * - "last": only Day 7 is dictation (the default for new practices).
 * - "both": Day 1 and Day 7 (the original loop, recommended).
 */
export type DictationPlan = "none" | "last" | "both";

/** In the order the picker lists them. */
export const DICTATION_PLANS: readonly DictationPlan[] = [
  "last",
  "both",
  "none",
];

/** What a new practice starts with. */
export const DEFAULT_DICTATION_PLAN: DictationPlan = "last";

/** The plan the picker marks as recommended. */
export const RECOMMENDED_DICTATION_PLAN: DictationPlan = "both";

/**
 * Progress saved before plans existed has no plan and keeps the loop it
 * began with: dictation on Day 1 and Day 7.
 */
export const LEGACY_DICTATION_PLAN: DictationPlan = "both";

/**
 * The plan chosen for practices not started yet (a personal setting, so
 * it follows the account like the other settings, D138).
 */
export const DICTATION_PLAN_KEY = "ll-dictation-plan:v1";

export function isDictationPlan(value: unknown): value is DictationPlan {
  return value === "none" || value === "last" || value === "both";
}

/**
 * A practice's plan: its own once it has progress (legacy progress has
 * none: "both"); before that, the learner's chosen plan or the default.
 */
export function dictationPlanOf(
  progress: { dictation?: DictationPlan } | null,
  preferred?: DictationPlan | null,
): DictationPlan {
  if (progress) return progress.dictation ?? LEGACY_DICTATION_PLAN;
  return preferred ?? DEFAULT_DICTATION_PLAN;
}

/** Whether `day` is a dictation day under `plan`. */
export function isDictationDay(day: CycleDay, plan: DictationPlan): boolean {
  if (day === 7) return plan !== "none";
  if (day === 1) return plan === "both";
  return false;
}

/** Whether a week has two dictations to compare (Day 1 → Day 7). */
export function comparesDays(plan: DictationPlan): boolean {
  return plan === "both";
}

/**
 * Whether the plan can still change: before anything of the week is done,
 * so a week never mixes two plans. A repeated week can choose again.
 */
export function canChangePlan(
  progress: {
    status: string;
    days: Partial<Record<string, { done: boolean } | undefined>>;
  } | null,
): boolean {
  if (!progress) return true;
  if (progress.status !== "in-progress") return false;
  return !Object.values(progress.days).some((record) => record?.done);
}

/**
 * The practice with a new plan for this week. Nothing of the week is done
 * (canChangePlan), so a half-done first day of the old kind is dropped
 * and that day starts fresh in its new form. Returns the same progress
 * when the plan can't change or doesn't.
 */
export function withPlan(progress: Progress, plan: DictationPlan): Progress {
  if (!canChangePlan(progress) || dictationPlanOf(progress) === plan) {
    return progress;
  }
  return { ...progress, days: {}, dictation: plan };
}

/**
 * The plan of one of a practice's weeks: the current week's, or a past
 * week's from history (weeks from before plans existed: "both").
 */
export function weekPlanOf(progress: Progress, week: number): DictationPlan {
  if (week === progress.week) return dictationPlanOf(progress);
  return (
    progress.history.find((w) => w.week === week)?.dictation ??
    LEGACY_DICTATION_PLAN
  );
}

/** The value the picker saves on this device, or null when unset or unreadable. */
export function parseStoredPlan(value: string | null): DictationPlan | null {
  return isDictationPlan(value) ? value : null;
}
