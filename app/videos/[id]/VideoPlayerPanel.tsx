"use client";

import { RemoteVideoFrame } from "@/components/extension/RemoteVideoFrame";
import { useExtensionMode } from "@/components/extension/useExtensionMode";
import { useRemotePlayer } from "@/components/extension/useRemotePlayer";
import { YouTubeFrame } from "@/components/youtube/YouTubeFrame";
import { useYouTubePlayer } from "@/components/youtube/useYouTubePlayer";

/**
 * Full video with YouTube's own controls (overview page); in the
 * extension's side panel, the video is the YouTube tab beside it (D280).
 */
export function VideoPlayerPanel({ youtubeId }: { youtubeId: string }) {
  const inExtension = useExtensionMode();
  const player = useYouTubePlayer(inExtension ? "" : youtubeId);
  const remote = useRemotePlayer(inExtension ? youtubeId : null);
  if (inExtension) {
    return <RemoteVideoFrame status={remote.status} isPlaying={false} />;
  }
  return <YouTubeFrame {...player} />;
}
