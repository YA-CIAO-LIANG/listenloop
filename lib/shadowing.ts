import { settleWeek, type CycleDay } from "./cycle";
import type { LocalDate } from "./dates";
import type { DictationPlan } from "./dictation-plan";
import {
  createProgress,
  pinVersion,
  withDay,
  type Progress,
  type ShadowingSentenceRecord,
} from "./progress";
import {
  DEFAULT_PASS_RULES,
  meetsShadowingMin,
  passRulesOf,
  type PassRules,
} from "./pass-rules";

/**
 * Shadowing is always on Days 2–6, and on Day 1 or Day 7 when the
 * practice's dictation plan leaves them without dictation (DPLAN).
 */
export type ShadowingDay = CycleDay;

/**
 * One attempt at a sentence: a recognized coverage, "I said it" by hand,
 * or skipping it after repeated failures (D52).
 */
export type ShadowingAttempt =
  { coverage: number } | { manual: true } | { skipped: true };

export type SentenceRecords = readonly ShadowingSentenceRecord[];

// --- One run (shared by the official run and retries) ---------------------

export function emptySentenceRecords(count: number): ShadowingSentenceRecord[] {
  return Array.from({ length: count }, () => ({ done: false, coverage: null }));
}

/** Index of the first sentence not yet done, or -1 when all are done. */
export function nextUnfinished(records: SentenceRecords): number {
  return records.findIndex((record) => !record.done);
}

/**
 * Records an attempt. A sentence is done once any attempt reaches the
 * practice's coverage minimum (D92; 60% by default) or the learner marks
 * it done by hand (when speech
 * recognition isn't available). The best coverage is kept; a done sentence
 * never becomes undone.
 */
export function recordAttempt(
  records: SentenceRecords,
  index: number,
  attempt: ShadowingAttempt,
  rules: PassRules = DEFAULT_PASS_RULES,
): SentenceRecords {
  const previous = records[index];
  if (!previous) return records;

  if ("manual" in attempt) {
    if (previous.done) return records;
    return records.map((r, i) => (i === index ? { ...r, done: true } : r));
  }
  if ("skipped" in attempt) {
    if (previous.done) return records;
    return records.map((r, i) =>
      i === index ? { ...r, done: true, skipped: true as const } : r,
    );
  }

  const coverage = Math.max(previous.coverage ?? 0, attempt.coverage);
  const done = previous.done || meetsShadowingMin(attempt.coverage, rules);
  if (done === previous.done && coverage === previous.coverage) return records;
  return records.map((r, i) => (i === index ? { ...r, done, coverage } : r));
}

/** Average of recognized coverage (manual-only sentences are left out). */
export function averageCoverage(records: SentenceRecords): number | null {
  const measured = records
    .map((r) => r.coverage)
    .filter((c): c is number => c !== null);
  if (measured.length === 0) return null;
  return measured.reduce((sum, c) => sum + c, 0) / measured.length;
}

// --- The official run (saved in Progress) ----------------------------------

/** Progress ready for shadowing on `day`, created or resumed. */
export function startShadowing(
  progress: Progress | null,
  videoId: string,
  day: ShadowingDay,
  sentenceCount: number,
  today: LocalDate,
  /** A created practice's version, fixed for the week when it starts (D44). */
  materialVersion?: number,
  /** The dictation plan a new practice starts with (DPLAN). */
  dictation?: DictationPlan,
): Progress {
  const base = pinVersion(
    progress ?? createProgress(videoId, today, dictation),
    materialVersion,
  );
  const record = base.days[day];
  if (record?.sentences?.length === sentenceCount) return base;
  return withDay(base, day, {
    done: false,
    sentences: emptySentenceRecords(sentenceCount),
  });
}

/**
 * Records an attempt in the official run. When every sentence is done, the
 * day is marked done with today's date. A finished day never changes again
 * (retries don't use this function).
 */
export function submitShadowing(
  progress: Progress,
  day: ShadowingDay,
  index: number,
  attempt: ShadowingAttempt,
  today: LocalDate,
): Progress {
  const record = progress.days[day];
  const sentences = record?.sentences;
  if (!record || !sentences || record.done) return progress;

  const next = recordAttempt(sentences, index, attempt, passRulesOf(progress));
  if (next === sentences) return progress;
  const done = nextUnfinished(next) === -1;
  const updated = withDay(progress, day, {
    done,
    ...(done ? { date: today } : {}),
    sentences: [...next],
  });
  // Without dictation (DPLAN), Day 7 is shadowing and finishing it closes
  // the week.
  return done && day === 7 ? settleWeek(updated) : updated;
}
