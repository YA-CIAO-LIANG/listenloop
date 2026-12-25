"use client";

import { useCallback, useEffect, useMemo } from "react";
import { DEFAULT_PADDING, paddedSegment } from "@/lib/player/padding";
import type { PracticeMaterial } from "@/lib/practice-material";
import { useAudioPlayer } from "./audio/useAudioPlayer";
import { useExtensionMode } from "./extension/useExtensionMode";
import { useRemotePlayer } from "./extension/useRemotePlayer";
import { sendToPanel } from "./extension/bridge";
import type { RemotePlayerStatus } from "@/lib/extension";
import {
  useYouTubePlayer,
  type PlayerError,
  type PlayerStatus,
} from "./youtube/useYouTubePlayer";

/** Sentence-by-sentence playback, whatever the material plays from. */
export type SentencePlayer = {
  kind: "youtube" | "audio";
  status: PlayerStatus;
  error: PlayerError | null;
  isPlaying: boolean;
  /**
   * Plays sentence `index`, then calls `onEnd` (not if stopped first).
   * `onStop`: in the extension (D305), the learner took the video in the
   * tab elsewhere, so it won't end.
   */
  playSentence: (
    index: number,
    onEnd?: () => void,
    onStop?: () => void,
  ) => void;
  stop: () => void;
  /** The YouTube player's mount point; unused for audio. */
  containerRef: (element: HTMLDivElement | null) => void;
  /**
   * In the extension's side panel (D280), a video plays in the learner's
   * own YouTube tab: what that tab is doing (null: not asked yet). Absent
   * on the site, where the video plays in the page.
   */
  remote?: RemotePlayerStatus | null;
  /** In the extension: the learner paused the sentence in the tab (D305). */
  paused?: boolean;
};

/**
 * A YouTube video plays each sentence's padded time range
 * (lib/player/padding.ts); a created practice plays each sentence's own
 * audio file, or its times in the learner's recording. Both hooks are always called (hooks can't be conditional);
 * the unused one stays idle: YouTube loads nothing until its frame mounts,
 * and audio has no files.
 */
export function useSentencePlayer(
  material: PracticeMaterial,
  /** Playback speed for audio (D73); YouTube always plays at 1×. */
  rate = 1,
  {
    markOnPage = false,
  }: {
    /**
     * In the side panel, mark each sentence as it plays on the page its
     * text was selected from (D306). Not for dictation: it would show the
     * answer.
     */
    markOnPage?: boolean;
  } = {},
): SentencePlayer {
  const { sentences } = material;
  // A learner's recording plays each sentence's padded times (D130).
  const clips = useMemo(
    () =>
      material.audioClips
        ? sentences.map((_, i) => paddedSegment(sentences, i, DEFAULT_PADDING))
        : null,
    [material.audioClips, sentences],
  );
  // In the side panel a video plays in the YouTube tab, not here (D280).
  const inExtension = useExtensionMode();
  const remoteId =
    inExtension && !material.audioUrls ? (material.youtubeId ?? null) : null;
  const youtube = useYouTubePlayer(remoteId ? "" : (material.youtubeId ?? ""));
  const remote = useRemotePlayer(remoteId);
  const audio = useAudioPlayer(material.audioUrls ?? NO_URLS, rate, clips);
  const remotePlay = remote.playSegment;
  const localPlay = youtube.playSegment;

  const playYouTubeSentence = useCallback(
    (index: number, onEnd?: () => void, onStop?: () => void) => {
      const { start, end } = paddedSegment(sentences, index, DEFAULT_PADDING);
      if (remoteId) remotePlay(start, end, onEnd, onStop);
      else localPlay(start, end, onEnd);
    },
    [remoteId, remotePlay, localPlay, sentences],
  );

  const marking = inExtension && markOnPage && !!material.audioUrls;
  const audioPlay = audio.playSentence;
  const playAudioSentence = useCallback(
    (index: number, onEnd?: () => void) => {
      if (marking) {
        sendToPanel({
          type: "page:highlight",
          text: sentences[index]?.en ?? null,
        });
      }
      audioPlay(index, onEnd);
    },
    [marking, audioPlay, sentences],
  );
  useEffect(() => {
    if (!marking) return;
    return () => {
      sendToPanel({ type: "page:highlight", text: null });
    };
  }, [marking]);

  if (material.audioUrls) {
    return {
      kind: "audio",
      ...audio,
      playSentence: playAudioSentence,
      containerRef: noop,
    };
  }
  if (remoteId) {
    return {
      kind: "youtube",
      // Practice pages wait for "ready"; a tab on another video still
      // lets the learner press play, which then says what to do.
      status: "ready",
      error: null,
      isPlaying: remote.isPlaying,
      playSentence: playYouTubeSentence,
      stop: remote.stop,
      containerRef: noop,
      remote: remote.status,
      paused: remote.paused,
    };
  }
  return {
    kind: "youtube",
    status: youtube.status,
    error: youtube.error,
    isPlaying: youtube.isPlaying,
    playSentence: playYouTubeSentence,
    stop: youtube.stop,
    containerRef: youtube.containerRef,
  };
}

const NO_URLS: readonly string[] = [];
const noop = () => {};
