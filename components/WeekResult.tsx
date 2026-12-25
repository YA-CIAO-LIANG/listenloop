"use client";

import { useFormatter, useTranslations } from "next-intl";
import { isDevTestMode } from "@/lib/config";
import { canStartNextWeek, officialScore, weekComparison } from "@/lib/cycle";
import { toLocalDate } from "@/lib/dates";
import { passRulesOf } from "@/lib/pass-rules";
import type { Progress, WeekSummary } from "@/lib/progress";
import { wordDiff } from "@/lib/scoring/word-diff";
import type { ProgressStore } from "@/lib/storage/progress-store";
import type { PracticeMaterial } from "@/lib/practice-material";
import { ButtonLink } from "./ButtonLink";
import { RewardGainedNote } from "./RewardBadge";
import { scoreDictation } from "@/lib/scoring/dictation";
import { pace } from "@/lib/speed";
import { ScoreBadge } from "./ScoreBadge";
import { ShareCard } from "./ShareCard";
import { Tag } from "./Tag";
import { QuizInvite } from "./QuizInvite";
import { StartNextWeekButton } from "./StartNextWeekButton";
import { WordDiffView } from "./WordDiffView";
import { PriceSurvey } from "./PriceSurvey";
import { WeekSurvey } from "./WeekSurvey";
import { useProgressVisible } from "./StoresProvider";

type WeekResultProps = {
  video: PracticeMaterial;
  /** Progress with Day 7 done and the week settled. */
  progress: Progress;
  store: ProgressStore;
};

/**
 * The official Day 7 completion screen: Day 1 → Day 7 accuracy with the
 * change (Day 7's alone when only Day 7 is dictation; neither without
 * dictation, D260), the verdict (passed, or another week from tomorrow), each
 * sentence compared, and earlier weeks.
 */
export function WeekResult({ video, progress, store }: WeekResultProps) {
  const tSpeed = useTranslations("speed");
  const t = useTranslations("week");
  const tCycle = useTranslations("cycle");
  const tHandout = useTranslations("handout");
  const tListen = useTranslations("listen");
  const format = useFormatter();
  const signedIn = useProgressVisible();
  // Day 1 → Day 7 only when the week dictated both (D260); with Day 7
  // only, its score; without dictation, just the verdict.
  const comparison = weekComparison(video.sentences, progress);
  const day7Record = progress.days[7];
  const day7Score =
    day7Record?.score !== undefined ? officialScore(day7Record) : undefined;
  if (!day7Record?.done) return null;

  const percent = (value: number) =>
    format.number(value, { style: "percent", maximumFractionDigits: 0 });
  // Compare the rounded percentages learners see, so the numbers add up.
  const points = (from: number, to: number) =>
    Math.round(to * 100) - Math.round(from * 100);
  const change = comparison ? points(comparison.day1, comparison.day7) : 0;
  const passed = progress.status === "passed";
  const rules = passRulesOf(progress);
  const canStart = canStartNextWeek(progress, toLocalDate(new Date()), {
    ignoreDates: isDevTestMode(),
  });
  const earlierWeeks = progress.history.slice(0, -1);
  // How Day 7 was heard (D73): its weighted score passes the week.
  const day7Raw = day7Record.score;
  const day7Pace = pace(
    video.sentences.map((s, i) =>
      scoreDictation(s.en, day7Record?.answers?.[i] ?? ""),
    ),
    day7Record?.speeds ?? [],
  );

  // A week's line in the history, with the dictations it had (D260).
  const historyRow = (week: WeekSummary) => {
    const result = week.passed ? t("passed") : t("notPassed");
    const day1 = week.day1Weighted ?? week.day1Score;
    const day7 = week.day7Weighted ?? week.day7Score;
    if (day1 !== undefined && day7 !== undefined) {
      return t("historyRow", {
        week: week.week,
        day1: percent(day1),
        day7: percent(day7),
        result,
      });
    }
    if (day7 !== undefined) {
      return t("historyRowDay7", {
        week: week.week,
        day7: percent(day7),
        result,
      });
    }
    return t("historyRowDone", { week: week.week, result });
  };

  return (
    <div className="practice-column mt-8 space-y-12">
      <div className="space-y-6">
        <p className="text-supporting text-success">
          <span aria-hidden="true">✓ </span>
          {tCycle("todayDone")}
        </p>
        <RewardGainedNote />
        <h2 className="font-display text-h2">
          {t("resultTitle", { week: progress.week })}
        </h2>

        {comparison ? (
          <div className="flex flex-wrap items-end gap-x-6 gap-y-2">
            <div>
              <p className="text-metadata tracking-widest text-ink-muted uppercase">
                {t("day1")}
              </p>
              <p className="font-display text-h1 text-ink-muted tabular-nums">
                {percent(comparison.day1)}
              </p>
            </div>
            <span aria-hidden="true" className="pb-3 font-display text-h2">
              →
            </span>
            <div>
              <p className="text-metadata tracking-widest text-ink-muted uppercase">
                {t("day7")}
              </p>
              <ScoreBadge score={comparison.day7} passed={passed} />
            </div>
          </div>
        ) : day7Score !== undefined ? (
          <div>
            <p className="text-metadata tracking-widest text-ink-muted uppercase">
              {t("day7")}
            </p>
            <ScoreBadge score={day7Score} passed={passed} />
          </div>
        ) : null}
        {day7Pace && day7Score !== undefined && (
          <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-supporting text-ink-muted">
            <Tag>{tSpeed(day7Pace)}</Tag>
            {day7Raw !== undefined &&
              Math.abs(day7Raw - day7Score) > 1e-9 &&
              tSpeed("raw", { score: percent(day7Raw) })}
          </p>
        )}
        {comparison && (
          <>
            <p
              className={`text-supporting ${change > 0 ? "text-success" : "text-ink-muted"}`}
            >
              {change > 0
                ? t("improved", { points: change })
                : change < 0
                  ? t("declined", { points: -change })
                  : t("same")}
            </p>

            <ShareCard
              text={{
                day1: percent(comparison.day1),
                day7: percent(comparison.day7),
                change:
                  change > 0
                    ? t("improved", { points: change })
                    : change < 0
                      ? t("declined", { points: -change })
                      : t("same"),
                improved: change > 0,
                title: video.title,
                titleZh: video.titleZh ?? null,
              }}
            />
          </>
        )}

        <p className="font-display text-h3">
          {passed
            ? day7Score === undefined
              ? t("passedAllDays")
              : t("passedMessage")
            : rules.day7.kind === "score"
              ? t("repeatScore", { min: percent(rules.day7.min) })
              : t("repeatImprove")}
        </p>
        {/* Did the words stick? The Day 7 quiz (D136). */}
        <QuizInvite
          videoId={video.id}
          day={7}
          dictated={day7Score !== undefined}
        />
        <div className="flex flex-wrap items-center gap-3">
          {passed ? (
            <>
              <ButtonLink href="/" variant="primary" arrow>
                {t("chooseNext")}
              </ButtonLink>
              <ButtonLink
                href={`/videos/${video.id}/handout`}
                variant="secondary"
              >
                {tHandout("open")}
              </ButtonLink>
              <ButtonLink
                href={`/videos/${video.id}/listen`}
                variant="secondary"
              >
                {tListen("open")}
              </ButtonLink>
            </>
          ) : canStart ? (
            <StartNextWeekButton progress={progress} store={store} />
          ) : (
            <p className="text-ink-muted">
              {t("nextTomorrow", { week: progress.week + 1 })}
            </p>
          )}
          <ButtonLink href={`/videos/${video.id}`} variant="ghost">
            {tCycle("backToVideo")}
          </ButtonLink>
        </div>
        {/* How was the week? One question and a comment (D164). */}
        {signedIn && <WeekSurvey videoId={video.id} week={progress.week} />}
        {/* What Plus is worth to them, once per device (D174). */}
        {signedIn && <PriceSurvey context="day7" />}
      </div>

      {day7Score !== undefined && (
        <section>
          <h2 className="mb-6 font-display text-h2">
            {comparison ? t("compareTitle") : t("sentencesTitle")}
          </h2>
          <ol className="border-t border-line">
            {video.sentences.map((sentence, index) => {
              const scores = comparison?.sentences[index];
              const improved =
                scores !== undefined && points(scores.day1, scores.day7) > 0;
              const day7Accuracy = scoreDictation(
                sentence.en,
                day7Record.answers?.[index] ?? "",
              ).accuracy;
              return (
                <li
                  key={sentence.i}
                  className="grid gap-3 border-b border-line py-6 split:grid-cols-[2rem_1fr_auto]"
                >
                  <span className="text-metadata text-ink-muted tabular-nums">
                    {String(index + 1).padStart(2, "0")}
                  </span>
                  <div className="space-y-1">
                    <WordDiffView
                      diff={wordDiff(
                        sentence.en,
                        progress.days[7]?.answers?.[index] ?? "",
                      )}
                    />
                    {/* The meaning right under the sentence (D78). */}
                    <p className="text-supporting text-ink-muted">
                      {sentence.zh}
                    </p>
                  </div>
                  <span className="text-supporting whitespace-nowrap text-ink-muted tabular-nums">
                    {scores
                      ? t("sentenceCompare", {
                          day1: percent(scores.day1),
                          day7: percent(scores.day7),
                        })
                      : t("sentenceDay7", { day7: percent(day7Accuracy) })}
                    {improved && (
                      <>
                        <span aria-hidden="true" className="text-success">
                          {" "}
                          ↑
                        </span>
                        <span className="sr-only">{t("improvedSr")}</span>
                      </>
                    )}
                  </span>
                </li>
              );
            })}
          </ol>
        </section>
      )}

      {earlierWeeks.length > 0 && (
        <section>
          <h2 className="mb-4 font-display text-h3">{t("history")}</h2>
          <ul className="space-y-1 text-supporting text-ink-muted">
            {earlierWeeks.map((week) => (
              <li key={week.week}>{historyRow(week)}</li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
