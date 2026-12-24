"use client";

import { useCallback, useEffect, useState } from "react";
import { onPanelMessage, sendToPanel } from "./bridge";

export type TabTime = {
  /** Seconds into the tab's video; null until the panel first answers. */
  time: number | null;
  playing: boolean;
  /** Jump the tab's video to `seconds` and play on. */
  seek: (seconds: number) => void;
};

/**
 * The learner's YouTube tab's playing time, for the bilingual transcript
 * (D281): the side panel reads it a few times a second while this is
 * mounted ("player:watch") and stops when it isn't.
 */
export function useTabTime(youtubeId: string): TabTime {
  const [time, setTime] = useState<number | null>(null);
  const [playing, setPlaying] = useState(false);

  useEffect(() => {
    const stop = onPanelMessage((message) => {
      if (message.type !== "player:time" || message.youtubeId !== youtubeId) {
        return;
      }
      setTime(message.time);
      setPlaying(message.playing);
    });
    const watch = () => sendToPanel({ type: "player:watch", youtubeId });
    watch();
    // Back to the panel: the learner may have changed the tab meanwhile.
    window.addEventListener("focus", watch);
    return () => {
      stop();
      window.removeEventListener("focus", watch);
      sendToPanel({ type: "player:unwatch" });
    };
  }, [youtubeId]);

  const seek = useCallback(
    (seconds: number) =>
      sendToPanel({ type: "player:seek", youtubeId, time: seconds }),
    [youtubeId],
  );

  return { time, playing, seek };
}
