"use client";

import Link from "next/link";
import { useTranslations } from "next-intl";
import type { ReactNode } from "react";
import { isDevTestMode } from "@/lib/config";
import { lockReason, type CycleDay } from "@/lib/cycle";
import { toLocalDate } from "@/lib/dates";
import { isCustomPracticeId, titleLang } from "@/lib/practice-material";
import type { ProgressStore } from "@/lib/storage/progress-store";
import { ButtonLink } from "./ButtonLink";
import { PracticeSkeleton } from "./Skeleton";
import { useVideoProgress } from "./useVideoProgress";
import {
  DayPlanContext,
  DayRulesContext,
  usePreferredPlan,
} from "./useDictationPlan";
import { passRulesOf } from "@/lib/pass-rules";
import { dictationPlanOf } from "@/lib/dictation-plan";

type DayGateProps = {
  videoId: string;
  videoTitle: string;
  day: CycleDay;
  /** The day's practice; mounted only once the day is open. */
  children: ReactNode;
  /** Injected in tests; defaults to localStorage. */
  store?: ProgressStore;
};

/**
 * Keeps locked days closed, even when opened by URL: the practice (which
 * would create records) mounts only once the day is open. Locked days say why
 * and where to go instead. Progress lives in the browser, so this is checked
 * on the client.
 */
export function DayGate({
  videoId,
  videoTitle,
  day,
  children,
  store,
}: DayGateProps) {
  const t = useTranslations("cycle");
  const { progress, loaded } = useVideoProgress(videoId, store);
  const [preferred] = usePreferredPlan();

  if (!loaded) return <PracticeLoading audio={isCustomPracticeId(videoId)} />;

  const reason = lockReason(progress, day, toLocalDate(new Date()), {
    ignoreDates: isDevTestMode(),
  });
  // The day's plan (D260): the practice's own, or the chosen one for a
  // practice that starts here.
  if (!reason) {
    return (
      <DayPlanContext value={dictationPlanOf(progress, preferred)}>
        <DayRulesContext value={passRulesOf(progress)}>
          {children}
        </DayRulesContext>
      </DayPlanContext>
    );
  }

  const previous = day - 1;
  return (
    <div className="practice-column space-y-4">
      <Link
        href={`/videos/${videoId}`}
        className="tap text-supporting text-ink-muted hover:text-ink"
      >
        <span aria-hidden="true">← </span>
        <span lang={titleLang(videoId)}>{videoTitle}</span>
      </Link>
      <h1 className="font-display text-h3">{t("lockedTitle", { day })}</h1>
      <p>
        {reason === "previous"
          ? t("lockedPrevious", { previous })
          : reason === "tomorrow"
            ? t("lockedTomorrow", { previous, day })
            : t("lockedWeekClosed")}
      </p>
      <div className="flex flex-wrap items-center gap-3">
        {reason === "previous" && (
          <ButtonLink
            href={`/videos/${videoId}/day/${previous}`}
            variant="primary"
            arrow
          >
            {t("goDay", { day: previous })}
          </ButtonLink>
        )}
        <ButtonLink
          href={`/videos/${videoId}`}
          variant={reason === "previous" ? "ghost" : "secondary"}
        >
          {t("backToVideo")}
        </ButtonLink>
      </div>
    </div>
  );
}

/**
 * A practice page before its practice is in place: the status line and a
 * skeleton the shape of the practice (D62), at least a screen tall so the
 * intro, credits, and footer stay below the first screen until the
 * practice replaces it (CLS, D120, D239). Shared by DayGate and the
 * practice's own code while it downloads (DaySession).
 */
export function PracticeLoading({ audio }: { audio: boolean }) {
  const t = useTranslations("cycle");
  return (
    <div className="practice-column min-h-svh space-y-4">
      <p role="status" className="text-ink-muted">
        {t("loading")}
      </p>
      <PracticeSkeleton audio={audio} />
    </div>
  );
}
