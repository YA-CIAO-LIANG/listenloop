"use client";

import Link from "next/link";
import { useTranslations } from "next-intl";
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
  const t = useTranslations("extension.watch");
  if (inExtension) {
    return (
      <div className="space-y-2">
        <RemoteVideoFrame status={remote.status} isPlaying={false} />
        {/* Back to the video's bilingual transcript (D281). */}
        <Link
          href={`/ext/youtube/${youtubeId}`}
          className="tap inline-block text-supporting text-ink-muted underline underline-offset-4 hover:text-ink"
        >
          {t("open")}
        </Link>
      </div>
    );
  }
  return <YouTubeFrame {...player} />;
}
