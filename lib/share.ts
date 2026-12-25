/**
 * The app as a share target (D282): on Android, ListenLoop installed as an
 * app (PWA, or the Play Store's TWA) appears in the share menu, and a
 * video shared from the YouTube app opens its practice. The manifest's
 * share_target sends GET /share?title=&text=&url=.
 */
import { parseYouTubeUrl } from "./youtube";

/** The share target's path, in app/manifest.ts and app/share/page.tsx. */
export const SHARE_PATH = "/share";

/** `?from=` on /materials/new when a share opened it. */
export const FROM_SHARE = "share";

const LINK = /https?:\/\/\S+/g;

/**
 * The YouTube video in what was shared, or null. The YouTube app puts the
 * link in `text` (often with the title before it), browsers in `url`.
 */
export function sharedYouTubeId(shared: {
  url?: string | null;
  text?: string | null;
  title?: string | null;
}): string | null {
  for (const field of [shared.url, shared.text, shared.title]) {
    if (!field) continue;
    for (const link of field.slice(0, 2_000).match(LINK) ?? []) {
      const id = parseYouTubeUrl(link);
      if (id) return id;
    }
  }
  return null;
}

/** The create page, for a shared video with no practice yet. */
export function shareCreatePath(youtubeId: string): string {
  return `/materials/new?${new URLSearchParams({ from: FROM_SHARE, youtube: youtubeId })}`;
}

export function parseShareCreateSource(query: {
  from?: string | string[];
  youtube?: string | string[];
}): string | null {
  if (query.from !== FROM_SHARE || typeof query.youtube !== "string") {
    return null;
  }
  return /^[\w-]{11}$/.test(query.youtube) ? query.youtube : null;
}

/** The first query value of a share field (a repeated one is ignored). */
export const shareField = (value: string | string[] | undefined) =>
  typeof value === "string" ? value : null;
