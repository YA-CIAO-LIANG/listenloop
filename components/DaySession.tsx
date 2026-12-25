"use client";

import dynamic from "next/dynamic";
import { useTranslations } from "next-intl";
import type { ReactNode } from "react";
import { taskForDay, type CycleDay, type DayTask } from "@/lib/cycle";
import { DEFAULT_DICTATION_PLAN } from "@/lib/dictation-plan";
import { DEFAULT_PASS_RULES } from "@/lib/pass-rules";
import {
  isCustomPracticeId,
  type PracticeMaterial,
} from "@/lib/practice-material";
import { PracticeLoading } from "./DayGate";
import { useDayPlan, useDayRules } from "./useDictationPlan";

// A day is dictation or shadowing, never both: the page loads only the
// one it shows (D120). DayGate renders on the server instead of the session
// (progress lives in the browser), so the session's code downloads after
// hydration; until it arrives the page keeps DayGate's screen-tall
// placeholder, or the intro and footer jump up and back down (CLS, D239).
// One variant per placeholder shape (`loading` gets no props).
const placeholder = (audio: boolean) =>
  function Loading() {
    return <PracticeLoading audio={audio} />;
  };
const importDictation = () =>
  import("./DictationSession").then((m) => m.DictationSession);
const importShadowing = () =>
  import("./ShadowingSession").then((m) => m.ShadowingSession);
const sessions = {
  dictation: {
    video: dynamic(importDictation, { loading: placeholder(false) }),
    audio: dynamic(importDictation, { loading: placeholder(true) }),
  },
  shadowing: {
    video: dynamic(importShadowing, { loading: placeholder(false) }),
    audio: dynamic(importShadowing, { loading: placeholder(true) }),
  },
};

/**
 * A practice day's session, by the practice's dictation plan (D260):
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
  /** Shadowing's intro is written here, with the practice's threshold. */
  intros: Record<Exclude<DayTask, "shadowing">, string>;
  startInRetry: boolean;
  /** Credits, below the intro. */
  children?: ReactNode;
}) {
  const plan = useDayPlan() ?? DEFAULT_DICTATION_PLAN;
  const task = taskForDay(day, plan);
  const rules = useDayRules() ?? DEFAULT_PASS_RULES;
  const tShadowing = useTranslations("shadowing");
  // The threshold is the practice's own (D92), 60% unless changed (D293).
  const intro =
    task !== "shadowing"
      ? intros[task]
      : day === 7
        ? tShadowing("introLast")
        : tShadowing("intro", { min: Math.round(rules.shadowingMin * 100) });
  // The practice area comes first so a whole sentence fits on one screen;
  // the intro and credits sit below it.
  const below = (
    <div className="practice-column mt-12 space-y-12">
      <p className="text-ink-muted">{intro}</p>
      {children}
    </div>
  );
  // The same shape as DayGate's placeholder, so nothing moves between them.
  const shape = isCustomPracticeId(video.id) ? "audio" : "video";
  const DictationSession = sessions.dictation[shape];
  const ShadowingSession = sessions.shadowing[shape];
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
