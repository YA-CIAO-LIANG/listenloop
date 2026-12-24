"use client";

import { useTranslations } from "next-intl";
import { VideoIcon } from "@/components/icons";
import type { RemotePlayerStatus } from "@/lib/extension";

/**
 * Where the video sits on practice pages in the extension's side panel
 * (D280): the video plays in the learner's YouTube tab beside the panel,
 * so this says so, and what to do when that tab shows another video.
 */
export function RemoteVideoFrame({
  status,
  isPlaying,
}: {
  status: RemotePlayerStatus | null;
  isPlaying: boolean;
}) {
  const t = useTranslations("extension.player");

  return (
    <div>
      <div className="flex min-h-24 items-center gap-4 rounded-base border border-line bg-band px-6 py-4">
        <VideoIcon
          className={`size-6 shrink-0 ${isPlaying ? "text-accent-ink" : "text-ink-muted"}`}
        />
        <div>
          <p className="font-medium">{t("title")}</p>
          <p className="text-supporting text-ink-muted">
            {isPlaying ? t("playing") : t("hint")}
          </p>
        </div>
      </div>
      {status === null && (
        <p role="status" className="mt-2 text-supporting text-ink-muted">
          {t("checking")}
        </p>
      )}
      {(status === "otherVideo" || status === "noTab") && (
        <p role="alert" className="mt-2 text-supporting text-error">
          {t(status)}
        </p>
      )}
    </div>
  );
}
