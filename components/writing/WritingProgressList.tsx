"use client";

import Link from "next/link";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { isCustomPromptId } from "@/lib/writing/custom";
import type { WritingProgress } from "@/lib/writing/progress";
import { Button } from "../Button";
import { useCustomTitles } from "./CustomPrompts";
import { useAllWritingProgress, useWritingData } from "./WritingProvider";

const GROUPS = ["in-progress", "repeat", "passed"] as const;

const linkClassName =
  "text-accent-ink underline decoration-1 underline-offset-4 hover:text-ink";

/** Days done this week, for the line under each title. */
const daysDone = (progress: WritingProgress) =>
  Object.values(progress.days).filter((day) => day?.done).length;

/**
 * WritingLoop's own progress page (D224): every prompt started, grouped
 * like listening's (in progress, waiting to repeat, passed). Each can be
 * removed after a confirmation; the prompt itself stays (an official one
 * in the library, the learner's own in My prompts), and the calendar,
 * the notebook, and the analytics keep their history.
 */
export function WritingProgressList({
  titles: officialTitles,
}: {
  /** Official prompt id → title (built on the server). */
  titles: Record<string, string>;
}) {
  const t = useTranslations("writingProgress");
  const customTitles = useCustomTitles();
  const titles = { ...officialTitles, ...customTitles };
  const all = useAllWritingProgress();
  const { removeProgress } = useWritingData();
  const [confirming, setConfirming] = useState<string | null>(null);
  const [removed, setRemoved] = useState<string | null>(null);

  if (!all) return <p className="text-ink-muted">{t("loading")}</p>;

  const titleOf = (id: string) => titles[id] ?? t("unknownPrompt");
  const sorted = [...all].sort((a, b) =>
    titleOf(a.promptId).localeCompare(titleOf(b.promptId)),
  );

  return (
    <div className="flex flex-col gap-10">
      <p aria-live="polite" className="text-supporting text-ink-muted">
        {removed && t("removed", { title: removed })}
      </p>
      {sorted.length === 0 ? (
        <div className="space-y-4">
          <p className="text-ink-muted">{t("empty")}</p>
          <Link
            href="/writing#writing-library"
            className={`tap ${linkClassName}`}
          >
            {t("toLibrary")}
          </Link>
        </div>
      ) : (
        GROUPS.map((status) => {
          const group = sorted.filter((p) => p.status === status);
          if (group.length === 0) return null;
          return (
            <section
              key={status}
              aria-labelledby={`writing-progress-${status}`}
            >
              <h2
                id={`writing-progress-${status}`}
                className="flex items-baseline gap-3 font-display text-h3"
              >
                {t(`groups.${status}`)}
                <span className="text-supporting font-normal text-ink-muted">
                  {t("count", { count: group.length })}
                </span>
              </h2>
              <ul className="mt-4 divide-y divide-line border-y border-line">
                {group.map((progress) => {
                  const { promptId } = progress;
                  const title = titleOf(promptId);
                  return (
                    <li key={promptId} className="py-4">
                      <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-3">
                        <div>
                          {titles[promptId] ? (
                            <Link
                              href={`/writing/${promptId}`}
                              className="font-medium hover:text-accent-ink"
                            >
                              {title}
                            </Link>
                          ) : (
                            <p className="font-medium text-ink-muted">
                              {title}
                            </p>
                          )}
                          <p className="text-supporting text-ink-muted">
                            {t("week", {
                              week: progress.week,
                              done: daysDone(progress),
                            })}
                          </p>
                        </div>
                        {confirming !== promptId && (
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => {
                              setConfirming(promptId);
                              setRemoved(null);
                            }}
                          >
                            {t("remove")}
                          </Button>
                        )}
                      </div>
                      {confirming === promptId && (
                        <div className="mt-4 space-y-3 rounded-base border border-error p-4">
                          <p className="text-supporting">
                            {t("removeConfirm", { title })}
                          </p>
                          {isCustomPromptId(promptId) && (
                            <p className="text-supporting text-ink-muted">
                              {t("removeKeepsPrompt")}
                            </p>
                          )}
                          <div className="flex flex-wrap gap-3">
                            <Button
                              variant="danger"
                              size="sm"
                              onClick={() => {
                                removeProgress(promptId);
                                setConfirming(null);
                                setRemoved(title);
                              }}
                            >
                              {t("removeButton")}
                            </Button>
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => setConfirming(null)}
                            >
                              {t("cancel")}
                            </Button>
                          </div>
                        </div>
                      )}
                    </li>
                  );
                })}
              </ul>
            </section>
          );
        })
      )}
    </div>
  );
}
