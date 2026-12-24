"use client";

import { AudioFrame } from "./audio/AudioFrame";
import { CaptionHint } from "./CaptionHint";
import { RemoteVideoFrame } from "./extension/RemoteVideoFrame";
import type { SentencePlayer } from "./useSentencePlayer";
import { YouTubeFrame } from "./youtube/YouTubeFrame";

/**
 * The player on practice pages: the YouTube video with the hint to turn
 * captions off, or the audio panel for created practices; in the
 * extension's side panel, a note that the video plays in the YouTube tab.
 */
export function PracticeFrame({ player }: { player: SentencePlayer }) {
  if (player.kind === "audio") {
    return (
      <AudioFrame
        status={player.status}
        error={player.error === "loadFailed" ? "loadFailed" : null}
        isPlaying={player.isPlaying}
      />
    );
  }
  if (player.remote !== undefined) {
    // In the extension's side panel: the video is in the YouTube tab (D280).
    return (
      <>
        <RemoteVideoFrame status={player.remote} isPlaying={player.isPlaying} />
        <CaptionHint />
      </>
    );
  }
  return (
    <>
      <YouTubeFrame
        containerRef={player.containerRef}
        status={player.status}
        error={player.error}
      />
      <CaptionHint />
    </>
  );
}
