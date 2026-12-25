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
  /** The learner paused the sentence in the tab (D305); it isn't over. */
  paused: boolean;
  /**
   * `onEnd` once the sentence ends; `onStop` if the learner takes the
   * video elsewhere instead, so it never will.
   */
  playSegment: (
    start: number,
    end: number,
    onEnd?: () => void,
    onStop?: () => void,
  ) => void;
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
  const [paused, setPaused] = useState(false);
  const current = useRef<{
    request: number;
    onEnd?: () => void;
    onStop?: () => void;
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
          setPaused(false);
          playing.onEnd?.();
          return;
        case "player:paused":
          if (playing?.request !== message.request) return;
          setIsPlaying(false);
          setPaused(true);
          return;
        case "player:resumed":
          if (playing?.request !== message.request) return;
          setIsPlaying(true);
          setPaused(false);
          return;
        case "player:stopped":
          if (playing?.request !== message.request) return;
          clearTimer();
          current.current = null;
          setIsPlaying(false);
          setPaused(false);
          playing.onStop?.();
          return;
        case "player:failed":
          if (playing?.request !== message.request) return;
          clearTimer();
          current.current = null;
          setIsPlaying(false);
          setPaused(false);
          setStatus(message.status);
          playing.onStop?.();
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
    (start: number, end: number, onEnd?: () => void, onStop?: () => void) => {
      if (!youtubeId) return;
      window.clearTimeout(current.current?.timer);
      setPaused(false);
      const request = nextRequest.current++;
      const timer = window.setTimeout(() => {
        if (current.current?.request !== request) return;
        current.current = null;
        setIsPlaying(false);
        setStatus("noTab");
        onStop?.();
      }, REMOTE_START_TIMEOUT_MS);
      current.current = { request, onEnd, onStop, timer };
      sendToPanel({ type: "player:play", request, youtubeId, start, end });
    },
    [youtubeId],
  );

  const stop = useCallback(() => {
    window.clearTimeout(current.current?.timer);
    current.current = null;
    setIsPlaying(false);
    setPaused(false);
    sendToPanel({ type: "player:stop" });
  }, []);

  return { status, isPlaying, paused, playSegment, stop };
}
