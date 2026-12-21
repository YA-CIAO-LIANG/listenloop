"use client";

import dynamic from "next/dynamic";
import type { ReactNode } from "react";
import { taskForDay, type CycleDay, type DayTask } from "@/lib/cycle";
import { DEFAULT_DICTATION_PLAN } from "@/lib/dictation-plan";
import type { PracticeMaterial } from "@/lib/practice-material";
import { useDayPlan } from "./useDictationPlan";

// A day is dictation or shadowing, never both: the page loads only the
// one it shows (D120). Both still render on the server, so nothing shifts.
const DictationSession = dynamic(() =>
  import("./DictationSession").then((m) => m.DictationSession),
);
const ShadowingSession = dynamic(() =>
  import("./ShadowingSession").then((m) => m.ShadowingSession),
);

/**
 * A practice day's session, by the practice's dictation plan (DPLAN):
 * shadowing on Days 2–6 and on Day 1 or 7 without dictation, dictation
 * otherwise. The page gives the title and intro of each task the day can
 * be; the plan comes from DayGate once progress has loaded.
 */
export function DaySession({
  video,
  day,
  titles,
  intros,
  startInRetry,
  children,
}: {
  video: PracticeMaterial;
  day: CycleDay;
  titles: Record<DayTask, string>;
  intros: Record<DayTask, string>;
  startInRetry: boolean;
  /** Credits, below the intro. */
  children?: ReactNode;
}) {
  const plan = useDayPlan() ?? DEFAULT_DICTATION_PLAN;
  const task = taskForDay(day, plan);
  // The practice area comes first so a whole sentence fits on one screen;
  // the intro and credits sit below it.
  const below = (
    <div className="practice-column mt-12 space-y-12">
      <p className="text-ink-muted">{intros[task]}</p>
      {children}
    </div>
  );
  return task === "shadowing" ? (
    <ShadowingSession
      video={video}
      day={day}
      dictationPlan={plan}
      title={titles[task]}
      startInRetry={startInRetry}
    >
      {below}
    </ShadowingSession>
  ) : (
    <DictationSession
      video={video}
      day={day === 7 ? 7 : 1}
      dictationPlan={plan}
      title={titles[task]}
      startInRetry={startInRetry}
    >
      {below}
    </DictationSession>
  );
}
