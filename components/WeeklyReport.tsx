"use client";

import {
  useAllWritingProgress,
  useChats,
  useWritingLog,
} from "./writing/WritingProvider";
import {
  writingWeeklyReport,
  type WritingWeeklyReport,
} from "@/lib/writing/analytics";
import { writingCalendar } from "@/lib/writing/log";
import { useFormatter, useTranslations } from "next-intl";
import { useEffect, useState } from "react";
import type { Activity } from "@/lib/activity";
import type { LocalDate } from "@/lib/dates";
import type { Progress } from "@/lib/progress";
import {
  reportWeek,
  WEEKLY_REPORT_DISMISSED_KEY,
  WRITING_REPORT_DISMISSED_KEY,
  weeklyReport,
  type WeeklyReport as Report,
} from "@/lib/weekly-report";
import { Button } from "./Button";
import { ButtonLink } from "./ButtonLink";
import { Card } from "./Card";
import { StatTile } from "./StatTile";
import { useStores } from "./StoresProvider";
import { useToday } from "./useToday";

type Area = "listening" | "writing";

/** Each area remembers its own dismissed week (D271). */
const dismissedKey = (area: Area) =>
  area === "writing"
    ? WRITING_REPORT_DISMISSED_KEY
    : WEEKLY_REPORT_DISMISSED_KEY;

function readDismissed(area: Area): string | null {
  try {
    return localStorage.getItem(dismissedKey(area));
  } catch {
    return null;
  }
}

/**
 * Last week's learning report (D176): one line of numbers, the rest
 * behind "details" (D261). From Monday for a few days
 * (lib/weekly-report.ts) until "got it", which this device remembers for
 * the week. One area per card (D271): listening's on the signed-in home
 * page under its calendar, writing's on /writing under its calendar;
 * never added together (D214). Drawn in the browser only: "this week" is
 * the viewer's.
 */
export function WeeklyReport({ area = "listening" }: { area?: Area }) {
  const today = useToday();
  const { progress, rewards } = useStores();
  const [data, setData] = useState<{
    progresses: Progress[];
    activity: Activity;
    dismissed: string | null;
  } | null>(null);

  useEffect(() => {
    let cancelled = false;
    Promise.all([progress.list(), rewards.getActivity()])
      .then(([progresses, activity]) => {
        if (!cancelled) {
          setData({ progresses, activity, dismissed: readDismissed(area) });
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [progress, rewards, area]);
  const writingProgress = useAllWritingProgress();
  const writingLog = useWritingLog();
  const chats = useChats();

  if (!today || !data || !writingProgress || !writingLog || !chats) {
    return null;
  }
  const span = reportWeek(today);
  if (!span || data.dismissed === span.week) return null;
  const dismiss = () => {
    try {
      localStorage.setItem(dismissedKey(area), span.week);
    } catch {
      // Private mode: it just shows again next visit.
    }
    setData({ ...data, dismissed: span.week });
  };
  if (area === "writing") {
    const writing = writingWeeklyReport({
      progresses: writingProgress,
      days: writingCalendar(writingLog, writingProgress, chats),
      activity: data.activity,
      today,
    });
    if (!writing) return null;
    return (
      <WritingReportCard
        from={span.from}
        to={span.to}
        report={writing}
        onDismiss={dismiss}
      />
    );
  }
  const listening = weeklyReport(data.progresses, data.activity, today);
  if (!listening) return null;
  return (
    <ReportCard
      from={span.from}
      to={span.to}
      report={listening}
      onDismiss={dismiss}
    />
  );
}

/** The card's title row: "Last week", its dates, and "got it". */
function ReportHeader({
  from,
  to,
  onDismiss,
}: {
  from: LocalDate;
  to: LocalDate;
  onDismiss: () => void;
}) {
  const t = useTranslations("weeklyReport");
  const format = useFormatter();
  // A calendar date, the same everywhere: noon UTC, shown in UTC.
  const day = (date: LocalDate) =>
    format.dateTime(new Date(`${date}T12:00:00Z`), {
      month: "numeric",
      day: "numeric",
      timeZone: "UTC",
    });
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
      <h2 className="font-medium">
        <span id="weekly-report-title">{t("title")}</span>
        <span className="sr-only"> · </span>
        <span className="ml-2 text-supporting font-normal text-ink-muted tabular-nums">
          {t("range", { from: day(from), to: day(to) })}
        </span>
      </h2>
      <Button variant="ghost" size="sm" onClick={onDismiss}>
        {t("dismiss")}
      </Button>
    </div>
  );
}

/** Writing's report on /writing (D271): its own line and details. */
function WritingReportCard({
  from,
  to,
  report,
  onDismiss,
}: {
  from: LocalDate;
  to: LocalDate;
  report: WritingWeeklyReport;
  onDismiss: () => void;
}) {
  const t = useTranslations("weeklyReport");
  return (
    <Card
      className="space-y-2 max-split:p-4"
      role="region"
      aria-labelledby="weekly-report-title"
    >
      <ReportHeader from={from} to={to} onDismiss={onDismiss} />
      <p className="text-supporting" data-testid="weekly-report-summary">
        {t("summaryWriting", {
          minutes: report.minutes,
          days: report.days,
          tasks: report.tasks,
        })}
      </p>
      <details className="group">
        <summary className="tap cursor-pointer text-supporting text-accent-ink underline-offset-4 hover:underline">
          {t("details")}
        </summary>
        <div className="mt-4">
          <WritingWeek report={report} />
        </div>
      </details>
    </Card>
  );
}

/** Listening's report on the home page: its own line and details. */
function ReportCard({
  from,
  to,
  report,
  onDismiss,
}: {
  from: LocalDate;
  to: LocalDate;
  report: Report;
  onDismiss: () => void;
}) {
  const t = useTranslations("weeklyReport");
  const tToday = useTranslations("today");
  const format = useFormatter();
  const percent = (n: number) =>
    format.number(n, { style: "percent", maximumFractionDigits: 0 });

  const accuracy = report.accuracy;
  const previousAccuracy = report.previousAccuracy;
  let change: string | null = null;
  if (accuracy !== null) {
    if (previousAccuracy === null) change = t("changeNone");
    else {
      const delta = Math.round((accuracy - previousAccuracy) * 100) / 100;
      change =
        delta > 0
          ? t("changeUp", { delta: percent(delta) })
          : delta < 0
            ? t("changeDown", { delta: percent(-delta) })
            : t("changeSame");
    }
  }

  // One line first (D261); the numbers, words, and suggestion on demand.
  const summary =
    t("summaryListening", {
      minutes: report.minutes,
      days: report.days,
      tasks: report.tasks,
    }) +
    (accuracy === null
      ? ""
      : t("summaryAccuracy", { accuracy: percent(accuracy) }));

  return (
    <Card
      className="space-y-2 max-split:p-4"
      role="region"
      aria-labelledby="weekly-report-title"
    >
      <ReportHeader from={from} to={to} onDismiss={onDismiss} />
      <p className="text-supporting" data-testid="weekly-report-summary">
        {summary}
      </p>
      <details className="group">
        <summary className="tap cursor-pointer text-supporting text-accent-ink underline-offset-4 hover:underline">
          {t("details")}
        </summary>
        <div data-testid="weekly-report-listening" className="mt-4 space-y-4">
          <ListeningWeek
            report={report}
            accuracy={accuracy}
            change={change}
            percent={percent}
          />
        </div>
      </details>
      {report.suggestion === "review" && (
        <ButtonLink href="/review" variant="primary" size="sm" arrow>
          {tToday("reviewStart")}
        </ButtonLink>
      )}
    </Card>
  );
}

/** Listening's part of the report: its own time, days, and tasks. */
function ListeningWeek({
  report,
  accuracy,
  change,
  percent,
}: {
  report: Report;
  accuracy: number | null;
  change: string | null;
  percent: (n: number) => string;
}) {
  const t = useTranslations("weeklyReport");
  return (
    <>
      <dl className="grid grid-cols-2 gap-4 wide:grid-cols-4">
        <StatTile
          label={t("minutes")}
          value={t("minutesValue", { n: report.minutes })}
        />
        <StatTile
          label={t("days")}
          value={t("daysValue", { n: report.days })}
        />
        <StatTile
          label={t("tasks")}
          value={t("tasksValue", { n: report.tasks })}
        />
        <StatTile
          label={t("accuracy")}
          value={accuracy === null ? t("accuracyNone") : percent(accuracy)}
          note={change ?? undefined}
        />
      </dl>
      {report.words.length > 0 && (
        <div className="space-y-2">
          <h4 className="text-supporting font-medium">{t("words")}</h4>
          <ul className="flex flex-wrap gap-2" lang="en">
            {report.words.map((word) => (
              <li
                key={word}
                className="rounded border border-line bg-surface px-2 py-1 text-supporting"
              >
                {word}
              </li>
            ))}
          </ul>
        </div>
      )}
      <div className="space-y-2">
        <h4 className="text-supporting font-medium">{t("suggestionTitle")}</h4>
        <p>{t(`suggestions.${report.suggestion}`)}</p>
      </div>
    </>
  );
}

/**
 * Writing's part of the report (WritingLoop, D190): its own time, days,
 * and tasks (D214), then the essays and back-translation days.
 */
function WritingWeek({ report }: { report: WritingWeeklyReport }) {
  const t = useTranslations("writingReport");
  const tr = useTranslations("weeklyReport");
  return (
    <div data-testid="weekly-report-writing" className="space-y-4">
      <dl className="grid grid-cols-2 gap-4 wide:grid-cols-4">
        <StatTile
          label={tr("minutes")}
          value={tr("minutesValue", { n: report.minutes })}
        />
        <StatTile
          label={tr("days")}
          value={tr("daysValue", { n: report.days })}
        />
        <StatTile
          label={tr("tasks")}
          value={tr("tasksValue", { n: report.tasks })}
        />
      </dl>
      {(report.essays > 0 || report.drills > 0) && (
        <p>{t("line", { essays: report.essays, drills: report.drills })}</p>
      )}
      {report.improvement !== null && (
        <p className="text-supporting text-ink-muted">
          {t("improvement", {
            n:
              report.improvement > 0
                ? `+${report.improvement}`
                : String(report.improvement),
          })}
        </p>
      )}
    </div>
  );
}
