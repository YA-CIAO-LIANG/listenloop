/**
 * The ListenLoop browser extension (D280): its side panel shows this site's
 * pages in a frame, so practicing, scoring, the 7-day cycle, and syncing to
 * the account are the site's own. The frame and the panel talk with
 * postMessage; this file is the site's half of that protocol. The
 * extension's half is extension/src/protocol.js; keep the two in step.
 */

/**
 * The extension's id: fixed by the public key in extension/manifest.json
 * (`key`), so the unpacked extension and the tests always have the same
 * one. A store listing gets its own id: add it with EXTENSION_IDS
 * (comma-separated) until the store's key is put in the manifest.
 */
export const EXTENSION_ID = "ebnaoggkjalgdocgdpebcphihnnckgcd";

/** Every extension id allowed to frame the site and message its pages. */
export function extensionIds(
  extra: string | undefined = process.env.NEXT_PUBLIC_EXTENSION_IDS,
): string[] {
  const more = (extra ?? "")
    .split(",")
    .map((id) => id.trim())
    .filter((id) => /^[a-p]{32}$/.test(id));
  return [...new Set([EXTENSION_ID, ...more])];
}

export const extensionOrigin = (id: string) => `chrome-extension://${id}`;

/**
 * Safari's extension pages (D304): Safari gives each install its own
 * random id, so there's no fixed one to name; any Safari extension page
 * is accepted, as frame-ancestors allows the whole scheme.
 */
export const SAFARI_EXTENSION_SCHEME = "safari-web-extension:";
const SAFARI_ORIGIN = /^safari-web-extension:\/\/[0-9A-Fa-f-]{36}$/;

/** Whether a message's origin is one of our extensions' pages. */
export function isExtensionOrigin(
  origin: string,
  ids: readonly string[] = extensionIds(),
): boolean {
  return (
    ids.some((id) => origin === extensionOrigin(id)) ||
    SAFARI_ORIGIN.test(origin)
  );
}

/**
 * The side panel's origin when this page is in it, else null. The site
 * may only be framed by our extension (CSP frame-ancestors), so a page
 * whose parent is one of our extensions' pages is in the side panel.
 */
export function extensionParentOrigin(): string | null {
  if (typeof window === "undefined" || window.parent === window) return null;
  const parent = window.location.ancestorOrigins?.[0];
  return parent && isExtensionOrigin(parent) ? parent : null;
}

/** Every message carries this marker, so others' messages are ignored. */
export const MESSAGE_MARK = "listenloop-extension";

/** The frame (this site) → the side panel. */
export type FrameMessage =
  /** Play `start`→`end` (seconds, padded) of the video in the tab. */
  | {
      type: "player:play";
      request: number;
      youtubeId: string;
      start: number;
      end: number;
    }
  | { type: "player:stop" }
  /** Report the tab's playing time (the bilingual transcript, D281). */
  | { type: "player:watch"; youtubeId: string }
  | { type: "player:unwatch" }
  /**
   * Bilingual captions drawn on the tab's video (D300): the lines, or
   * none (`lines: []`) to take them off, as practicing does.
   */
  | {
      type: "captions:set";
      youtubeId: string;
      lines: CaptionLine[];
      /** Caption text size (D305); medium when missing. */
      size?: "small" | "medium" | "large";
    }
  /** Jump the tab's video to `time` (seconds) and play on from there. */
  | { type: "player:seek"; youtubeId: string; time: number }
  /** Is the tab showing this video, ready to play? */
  | { type: "player:check"; youtubeId: string }
  /** Read the transcript YouTube shows for the tab's video. */
  | { type: "transcript:get"; youtubeId: string }
  /** The text the learner selected on a page (the context menu). */
  | { type: "selection:get" }
  /** Open a page of this site in a new tab (signing in can't be framed). */
  | { type: "open"; path: string }
  /**
   * Mark the sentence being practiced on the page its text was selected
   * from, like a karaoke highlighter (D306); null takes the mark off.
   */
  | { type: "page:highlight"; text: string | null };

/** Part of an English caption line: a word with its Chinese over it. */
export type CaptionPart = { text: string; gloss: string | null };

/** A word of a caption line explained: the word, part of speech, Chinese. */
export type CaptionNote = { word: string; pos: string | null; zh: string };

/**
 * A line of the captions on the video (D300, D305): English (null when the
 * learner shows Chinese only), Chinese if any; `parts`: the English cut
 * into words with their Chinese; `notes`: its words explained.
 */
export type CaptionLine = {
  start: number;
  end: number;
  en: string | null;
  zh: string | null;
  parts?: CaptionPart[];
  notes?: CaptionNote[];
};

/** The most caption lines sent to the tab (a long video has fewer). */
export const MAX_CAPTION_LINES = 3_000;

/** What the tab's video is doing, as the side panel reports it. */
export type RemotePlayerStatus =
  | "ready"
  /** The tab shows another video, or none: open the practice's video. */
  | "otherVideo"
  /** The panel can't reach the tab (closed, or not a YouTube page). */
  | "noTab";

/** The side panel → the frame. */
export type PanelMessage =
  | { type: "player:status"; status: RemotePlayerStatus; youtubeId?: string }
  | { type: "player:playing"; request: number }
  | { type: "player:ended"; request: number }
  /**
   * The learner paused or resumed the sentence in the tab (D305): it
   * stays the current one, and ends as usual once resumed.
   */
  | { type: "player:paused"; request: number }
  | { type: "player:resumed"; request: number }
  /** The learner took the video elsewhere: the sentence won't end. */
  | { type: "player:stopped"; request: number }
  | { type: "player:failed"; request: number; status: RemotePlayerStatus }
  /** The tab's video time while watched (a few times a second, D281). */
  | { type: "player:time"; youtubeId: string; time: number; playing: boolean }
  | {
      type: "transcript";
      youtubeId: string;
      /** "0:01\nWords…" lines, as YouTube's "Show transcript" shows them. */
      text: string | null;
    }
  | {
      type: "selection";
      text: string | null;
      /** The page the text was selected on. */
      title: string | null;
      url: string | null;
    };

/** A message from the side panel, or null when it isn't one. */
export function parsePanelMessage(data: unknown): PanelMessage | null {
  if (!isRecord(data) || data.mark !== MESSAGE_MARK) return null;
  const { type } = data;
  const status = isStatus(data.status) ? data.status : null;
  const request = typeof data.request === "number" ? data.request : null;
  switch (type) {
    case "player:status":
      return status
        ? {
            type,
            status,
            youtubeId: isYouTubeId(data.youtubeId) ? data.youtubeId : undefined,
          }
        : null;
    case "player:playing":
    case "player:ended":
    case "player:paused":
    case "player:resumed":
    case "player:stopped":
      return request === null ? null : { type, request };
    case "player:failed":
      return request === null || !status ? null : { type, request, status };
    case "player:time":
      return isYouTubeId(data.youtubeId) &&
        typeof data.time === "number" &&
        Number.isFinite(data.time) &&
        data.time >= 0
        ? {
            type,
            youtubeId: data.youtubeId,
            time: data.time,
            playing: data.playing === true,
          }
        : null;
    case "transcript":
      return isYouTubeId(data.youtubeId)
        ? {
            type,
            youtubeId: data.youtubeId,
            text: boundedText(data.text, MAX_TRANSCRIPT_CHARS),
          }
        : null;
    case "selection":
      return {
        type,
        text: boundedText(data.text, MAX_SELECTION_CHARS),
        title: boundedText(data.title, 300),
        url:
          typeof data.url === "string" && /^https?:\/\//.test(data.url)
            ? data.url.slice(0, 2_000)
            : null,
      };
    default:
      return null;
  }
}

/** A frame message, marked for the side panel. */
export function frameMessage(message: FrameMessage) {
  return { mark: MESSAGE_MARK, ...message };
}

/** A transcript longer than this is cut (a 5-minute practice is far less). */
export const MAX_TRANSCRIPT_CHARS = 200_000;
/** Selected text longer than this is cut; the form checks the plan's limit. */
export const MAX_SELECTION_CHARS = 20_000;

const STATUSES: readonly RemotePlayerStatus[] = [
  "ready",
  "otherVideo",
  "noTab",
];
const isStatus = (value: unknown): value is RemotePlayerStatus =>
  STATUSES.includes(value as RemotePlayerStatus);
const isYouTubeId = (value: unknown): value is string =>
  typeof value === "string" && /^[\w-]{11}$/.test(value);
const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null;

function boundedText(value: unknown, max: number): string | null {
  if (typeof value !== "string") return null;
  const text = value.replace(/\r\n?/g, "\n").trim();
  return text ? text.slice(0, max) : null;
}

/**
 * Only paths of this site may be opened from the frame: "/login?next=…",
 * never another host (an open redirect).
 */
export function isSitePath(path: string): boolean {
  return /^\/(?!\/)[\w\-./?=&%]*$/.test(path) && !path.includes("\\");
}

/** `?from=` on /materials/new when the side panel opened it. */
export const FROM_EXTENSION = "extension";

/**
 * The create page, opened by the side panel (D280): from the tab's
 * YouTube video, or from the text selected on a page (the text itself is
 * passed with postMessage, never in the address).
 */
export function extensionCreatePath(
  source: { youtubeId: string } | { text: true },
): string {
  const query = new URLSearchParams({ from: FROM_EXTENSION });
  if ("youtubeId" in source) query.set("youtube", source.youtubeId);
  else query.set("source", "text");
  return `/materials/new?${query}`;
}

/** What the side panel asked the create page to start from, if anything. */
export type ExtensionCreateSource =
  { kind: "youtube"; youtubeId: string } | { kind: "text" } | null;

export function parseExtensionCreateSource(query: {
  from?: string | string[];
  youtube?: string | string[];
  source?: string | string[];
}): ExtensionCreateSource {
  if (query.from !== FROM_EXTENSION) return null;
  if (typeof query.youtube === "string" && isYouTubeId(query.youtube)) {
    return { kind: "youtube", youtubeId: query.youtube };
  }
  return query.source === "text" ? { kind: "text" } : null;
}
