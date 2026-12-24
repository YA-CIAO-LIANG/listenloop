"use client";

import { useTranslations } from "next-intl";
import { useEffect, useState } from "react";
import { Button } from "@/components/Button";
import {
  transcriptLines,
  watchTimeKey,
  type WatchLine,
} from "@/lib/extension-watch";
import { readTabTranscript } from "./panel-requests";
import { WatchTranscript } from "./WatchTranscript";

/**
 * The transcript of a video with no practice yet (D281): the English
 * lines YouTube shows, read from the learner's tab. Chinese comes once
 * the learner makes a practice of it (the action, from the page).
 */
export function TabTranscript({ youtubeId }: { youtubeId: string }) {
  const t = useTranslations("extension.watch");
  const [lines, setLines] = useState<WatchLine[] | null | "loading">("loading");
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let live = true;
    void readTabTranscript(youtubeId).then((text) => {
      if (!live) return;
      const read = text ? transcriptLines(text) : [];
      setLines(read.length > 0 ? read : null);
    });
    return () => {
      live = false;
    };
  }, [youtubeId, attempt]);

  if (lines === "loading") {
    return (
      <p role="status" className="text-supporting text-ink-muted">
        {t("reading")}
      </p>
    );
  }
  if (lines === null) {
    return (
      <div role="alert" className="space-y-3">
        <p className="text-supporting text-error">{t("noTranscript")}</p>
        <Button
          variant="secondary"
          size="sm"
          onClick={() => {
            setLines("loading");
            setAttempt((n) => n + 1);
          }}
        >
          {t("retry")}
        </Button>
      </div>
    );
  }
  return (
    <WatchTranscript
      youtubeId={youtubeId}
      lines={lines}
      timeKey={watchTimeKey(youtubeId)}
    />
  );
}
