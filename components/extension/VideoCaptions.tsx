"use client";

import { useTranslations } from "next-intl";
import { useEffect, useSyncExternalStore } from "react";
import {
  CAPTION_MODES,
  CAPTION_PREFS_KEY,
  CAPTION_SIZES,
  DEFAULT_CAPTION_PREFS,
  OLD_CAPTIONS_KEY,
  captionLines,
  hasWords,
  parseCaptionPrefs,
  serializeCaptionPrefs,
  type CaptionPrefs,
} from "@/lib/caption-modes";
import { MAX_CAPTION_LINES } from "@/lib/extension";
import type { WatchLine } from "@/lib/extension-watch";
import { SegmentedControl } from "../SegmentedControl";
import { sendToPanel } from "./bridge";

/** The learner's captions on the video (D300, D305), on this device. */
const PREFS_EVENT = "ll-ext-captions";

let cachedKey: string | null = null;
let cachedPrefs: CaptionPrefs = DEFAULT_CAPTION_PREFS;

function readPrefs(): CaptionPrefs {
  try {
    const saved = window.localStorage.getItem(CAPTION_PREFS_KEY);
    const old = window.localStorage.getItem(OLD_CAPTIONS_KEY);
    // The same object while nothing changed (useSyncExternalStore).
    const key = JSON.stringify([saved, old]);
    if (key !== cachedKey) {
      cachedKey = key;
      cachedPrefs = parseCaptionPrefs(saved, old);
    }
  } catch {
    // Private mode: the default.
  }
  return cachedPrefs;
}

function subscribePrefs(changed: () => void) {
  window.addEventListener(PREFS_EVENT, changed);
  return () => window.removeEventListener(PREFS_EVENT, changed);
}

function writePrefs(prefs: CaptionPrefs) {
  try {
    window.localStorage.setItem(
      CAPTION_PREFS_KEY,
      serializeCaptionPrefs(prefs),
    );
  } catch {
    // Private mode: nothing kept, so the default stays.
  }
  window.dispatchEvent(new Event(PREFS_EVENT));
}

/** The learner's choice of captions on the video, kept on this device. */
export function useCaptionPrefs(): CaptionPrefs {
  return useSyncExternalStore(
    subscribePrefs,
    readPrefs,
    () => DEFAULT_CAPTION_PREFS,
  );
}

/**
 * Draws `lines` as captions on the YouTube tab's video (D300) the way the
 * learner picks (D305), while mounted; takes them off after.
 */
export function useVideoCaptions(
  youtubeId: string,
  lines: readonly WatchLine[],
) {
  const prefs = useCaptionPrefs();
  useEffect(() => {
    const shown = captionLines(lines, prefs.mode, MAX_CAPTION_LINES);
    const send = () =>
      sendToPanel({
        type: "captions:set",
        youtubeId,
        lines: shown,
        size: prefs.size,
      });
    send();
    window.addEventListener("focus", send);
    return () => {
      window.removeEventListener("focus", send);
      sendToPanel({ type: "captions:set", youtubeId, lines: [] });
    };
  }, [prefs, lines, youtubeId]);
}

/** "Captions on the video": how they show, and their size (D305). */
export function CaptionSettings({ lines }: { lines: readonly WatchLine[] }) {
  const t = useTranslations("extension.watch");
  const prefs = useCaptionPrefs();
  const withWords = hasWords(lines);
  return (
    <div className="space-y-2 border-y border-line py-3">
      <h3 className="text-supporting font-medium text-ink">
        {t("onVideo.title")}
      </h3>
      <SegmentedControl
        legend={t("onVideo.modeLegend")}
        value={prefs.mode}
        options={CAPTION_MODES.map((mode) => ({
          value: mode,
          label: t(`onVideo.modes.${mode}`),
        }))}
        onChange={(mode) => writePrefs({ ...prefs, mode })}
        optionWidthClassName="min-w-12"
      />
      <p className="text-supporting text-ink-muted">
        {t(`onVideo.modeHints.${prefs.mode}`)}
      </p>
      {prefs.mode !== "off" && (
        <SegmentedControl
          legend={t("onVideo.sizeLegend")}
          value={prefs.size}
          options={CAPTION_SIZES.map((size) => ({
            value: size,
            label: t(`onVideo.sizes.${size}`),
          }))}
          onChange={(size) => writePrefs({ ...prefs, size })}
          optionWidthClassName="min-w-12"
        />
      )}
      {(prefs.mode === "words" || prefs.mode === "explain") && (
        <p className="text-supporting text-ink-muted">
          {withWords ? t("onVideo.wordsHint") : t("onVideo.noWords")}
        </p>
      )}
    </div>
  );
}

/**
 * Captions on the YouTube tab's video while shadowing in the side panel
 * (Joe, 2026-12-26): the sentences are already on screen, so showing them
 * gives nothing away. Dictation never uses this.
 */
export function ShadowingCaptions({
  youtubeId,
  lines,
}: {
  youtubeId: string;
  lines: readonly WatchLine[];
}) {
  useVideoCaptions(youtubeId, lines);
  return <CaptionSettings lines={lines} />;
}
