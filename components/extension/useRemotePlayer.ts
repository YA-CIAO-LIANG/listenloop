"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { RemotePlayerStatus } from "@/lib/extension";
import { onPanelMessage, sendToPanel } from "./bridge";

/** No "playing" from the tab within this time: the tab didn't answer. */
export const REMOTE_START_TIMEOUT_MS = 6_000;

export type RemotePlayer = {
  /** null until the side panel answers the first check. */
  status: RemotePlayerStatus | null;
  isPlaying: boolean;
  playSegment: (start: number, end: number, onEnd?: () => void) => void;
  stop: () => void;
};

/**
 * Plays a YouTube practice in the learner's own YouTube tab (D280): the
 * side panel passes each "play start→end" to the extension, which seeks
 * the tab's video, plays, and pauses at the end. Idle when `youtubeId` is
 * null (not in the extension, or not a video).
 */
export function useRemotePlayer(youtubeId: string | null): RemotePlayer {
  const [status, setStatus] = useState<RemotePlayerStatus | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const current = useRef<{
    request: number;
    onEnd?: () => void;
    timer?: number;
  } | null>(null);
  const nextRequest = useRef(1);

  useEffect(() => {
    if (!youtubeId) return;
    const clearTimer = () => window.clearTimeout(current.current?.timer);
    const stop = onPanelMessage((message) => {
      const playing = current.current;
      switch (message.type) {
        case "player:status":
          setStatus(
            message.status === "ready" && message.youtubeId !== youtubeId
              ? "otherVideo"
              : message.status,
          );
          return;
        case "player:playing":
          if (playing?.request !== message.request) return;
          clearTimer();
          setIsPlaying(true);
          setStatus("ready");
          return;
        case "player:ended":
          if (playing?.request !== message.request) return;
          clearTimer();
          current.current = null;
          setIsPlaying(false);
          playing.onEnd?.();
          return;
        case "player:failed":
          if (playing?.request !== message.request) return;
          clearTimer();
          current.current = null;
          setIsPlaying(false);
          setStatus(message.status);
          return;
      }
    });
    const check = () => sendToPanel({ type: "player:check", youtubeId });
    check();
    // Practicing starts with the video paused (D302): it may be playing
    // on from the bilingual transcript, or from the learner's own play.
    sendToPanel({ type: "player:stop" });
    // Coming back to the panel: the learner may have changed the tab.
    window.addEventListener("focus", check);
    return () => {
      stop();
      window.removeEventListener("focus", check);
      clearTimer();
      // Leaving mid-sentence: the tab doesn't play on by itself.
      if (current.current) sendToPanel({ type: "player:stop" });
      current.current = null;
    };
  }, [youtubeId]);

  const playSegment = useCallback(
    (start: number, end: number, onEnd?: () => void) => {
      if (!youtubeId) return;
      window.clearTimeout(current.current?.timer);
      const request = nextRequest.current++;
      const timer = window.setTimeout(() => {
        if (current.current?.request !== request) return;
        current.current = null;
        setIsPlaying(false);
        setStatus("noTab");
      }, REMOTE_START_TIMEOUT_MS);
      current.current = { request, onEnd, timer };
      sendToPanel({ type: "player:play", request, youtubeId, start, end });
    },
    [youtubeId],
  );

  const stop = useCallback(() => {
    window.clearTimeout(current.current?.timer);
    current.current = null;
    setIsPlaying(false);
    sendToPanel({ type: "player:stop" });
  }, []);

  return { status, isPlaying, playSegment, stop };
}
