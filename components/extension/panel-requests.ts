"use client";

import { askPanel } from "./bridge";

/**
 * The transcript YouTube shows for the video in the learner's tab, read
 * by the extension from the page (D280), as "0:01\nWords…" lines; null
 * when there is none or the panel doesn't answer.
 */
export function readTabTranscript(youtubeId: string): Promise<string | null> {
  return askPanel(
    { type: "transcript:get", youtubeId },
    (answer) =>
      answer.type === "transcript" && answer.youtubeId === youtubeId
        ? answer.text
        : undefined,
    20_000,
  );
}

/** What the learner selected before "Practice the selected text". */
export type TabSelection = {
  text: string;
  title: string | null;
  url: string | null;
};

export function readTabSelection(): Promise<TabSelection | null> {
  return askPanel({ type: "selection:get" }, (answer) =>
    answer.type === "selection"
      ? answer.text
        ? { text: answer.text, title: answer.title, url: answer.url }
        : null
      : undefined,
  );
}
