"use client";

import { useTranslations } from "next-intl";
import { useId } from "react";
import {
  DICTATION_PLANS,
  RECOMMENDED_DICTATION_PLAN,
  type DictationPlan,
} from "@/lib/dictation-plan";
import { Tag } from "./Tag";

/**
 * Which days of the week are dictation (DPLAN): Day 7 only (the default),
 * Day 1 and Day 7 (recommended), or none. A fieldset of native radios,
 * each with a one-line hint. While the week has started it's read-only:
 * one line with the plan and when it can change.
 */
export function DictationPlanPicker({
  plan,
  editable,
  onChange,
  busy = false,
}: {
  plan: DictationPlan;
  /** False once the week has a finished day (canChangePlan). */
  editable: boolean;
  onChange: (plan: DictationPlan) => void;
  busy?: boolean;
}) {
  const t = useTranslations("dictationPlan");
  const id = useId();

  if (!editable) {
    return (
      <p
        className="text-supporting text-ink-muted"
        data-testid="dictation-plan"
      >
        {t("current", { plan: t(`plans.${plan}`) })}
      </p>
    );
  }

  return (
    <fieldset
      className="space-y-2"
      aria-busy={busy || undefined}
      data-testid="dictation-plan"
    >
      <legend className="mb-1 font-medium">{t("legend")}</legend>
      {DICTATION_PLANS.map((value) => (
        <label
          key={value}
          className="flex min-h-11 cursor-pointer items-start gap-2"
        >
          <input
            type="radio"
            name={`${id}-plan`}
            value={value}
            checked={plan === value}
            onChange={() => onChange(value)}
            className="mt-1 size-4 shrink-0 accent-(--ll-accent)"
          />
          <span>
            <span className="inline-flex flex-wrap items-center gap-2">
              {t(`plans.${value}`)}
              {value === RECOMMENDED_DICTATION_PLAN && (
                <Tag tone="accent">{t("recommended")}</Tag>
              )}
            </span>
            <span className="block text-supporting text-ink-muted">
              {t(`hints.${value}`)}
            </span>
          </span>
        </label>
      ))}
      <p className="text-supporting text-ink-muted">{t("note")}</p>
    </fieldset>
  );
}
