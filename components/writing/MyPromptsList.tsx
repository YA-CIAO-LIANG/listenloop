"use client";

import Link from "next/link";
import { useTranslations } from "next-intl";
import { ButtonLink } from "../ButtonLink";
import { CustomPromptDelete, useCustomName } from "./CustomPrompts";
import { useAllWritingProgress, useCustomPrompts } from "./WritingProvider";

/**
 * My prompts (D225): the learner's own writing prompts, each with where
 * its week is and the two ways to delete (only its progress, or the
 * prompt and its progress). Writing's counterpart of My materials.
 */
export function MyPromptsList() {
  const t = useTranslations("writingCustom");
  const tp = useTranslations("writingProgress");
  const prompts = useCustomPrompts();
  const progresses = useAllWritingProgress();
  const name = useCustomName();
  if (!prompts || !progresses) {
    return <p className="text-ink-muted">{tp("loading")}</p>;
  }
  return (
    <div className="flex flex-col gap-6">
      <div>
        <ButtonLink href="/writing/new" variant="primary" size="sm">
          {t("new")}
        </ButtonLink>
      </div>
      {prompts.length === 0 ? (
        <p className="text-ink-muted">{t("empty")}</p>
      ) : (
        <ul className="divide-y divide-line border-y border-line">
          {prompts.map((prompt) => {
            const progress = progresses.find((p) => p.promptId === prompt.id);
            const done = progress
              ? Object.values(progress.days).filter((d) => d?.done).length
              : 0;
            return (
              <li key={prompt.id} className="flex flex-col gap-3 py-4">
                <div>
                  <Link
                    href={`/writing/${prompt.id}`}
                    className="font-medium hover:text-accent-ink"
                  >
                    {name(prompt)}
                  </Link>
                  <p className="text-supporting text-ink-muted">
                    {t(`kinds.${prompt.kind}.name`)} ·{" "}
                    {progress
                      ? tp("week", { week: progress.week, done })
                      : t("notStarted")}
                  </p>
                </div>
                <CustomPromptDelete prompt={prompt} stay />
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
