"use client";

import Link from "next/link";
import { useFormatter, useTranslations } from "next-intl";
import type { PracticeTarget } from "@/lib/practice-target";

type PassTargetProps = {
  videoId: string;
  target: PracticeTarget;
};

/**
 * One line under the practice's progress bar (D272): what finishes the
 * day (and, on Day 7's dictation, what passes the week) under this
 * practice's own rules, with a link to change them on the video page.
 * Free accounts see the link too; the settings there say changing them is
 * a paid feature.
 */
export function PassTarget({ videoId, target }: PassTargetProps) {
  const t = useTranslations("passTarget");
  const format = useFormatter();
  const percent = (value: number) =>
    format.number(value, { style: "percent", maximumFractionDigits: 0 });

  const parts =
    target.kind === "shadowing"
      ? [t("shadowing", { min: percent(target.min) })]
      : [
          target.min > 0
            ? t("dictationMin", { min: percent(target.min) })
            : t("dictationAny"),
          target.week?.kind === "improve"
            ? t("weekImprove")
            : target.week?.kind === "score"
              ? t("weekScore", { score: percent(target.week.min) })
              : target.week?.kind === "finish"
                ? t("weekFinish")
                : null,
        ].filter((part): part is string => part !== null);

  return (
    <p data-testid="pass-target" className="text-supporting text-ink-muted">
      {parts.join(t("separator"))}{" "}
      <Link
        href={`/videos/${videoId}#pass-rules`}
        aria-label={t("adjustLabel")}
        className="tap text-accent-ink underline decoration-1 underline-offset-4 hover:text-ink"
      >
        {t("adjust")}
      </Link>
    </p>
  );
}
