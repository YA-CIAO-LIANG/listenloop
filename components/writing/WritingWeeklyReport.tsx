"use client";

import dynamic from "next/dynamic";
import { useProgressVisible } from "../StoresProvider";

// Signed-in learners only, like listening's on the home page (D120).
const WeeklyReport = dynamic(() =>
  import("../WeeklyReport").then((m) => m.WeeklyReport),
);

/**
 * Writing's last-week report on /writing, under its calendar (D271):
 * signed in only, like the home page's listening report (D176).
 */
export function WritingWeeklyReport() {
  const visible = useProgressVisible();
  if (!visible) return null;
  return <WeeklyReport area="writing" />;
}
