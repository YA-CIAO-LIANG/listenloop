"use client";

import { useTranslations } from "next-intl";
import {
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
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
import { formatClock, lineAt, type WatchLine } from "@/lib/extension-watch";
import { SegmentedControl } from "../SegmentedControl";
import { sendToPanel } from "./bridge";
import { usePracticeTimer } from "../usePracticeTimer";
import { useTabTime } from "./useTabTime";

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

/** After the learner scrolls the list, it stops following for this long. */
const FOLLOW_PAUSE_MS = 4_000;

/**
 * The bilingual transcript beside the learner's YouTube tab (D281): every
 * line, English and (once there is one) Chinese; the one being said now
 * highlighted and kept in view; a tap on a line plays the video from it.
 * Watching counts as practice time (D74) under `timeKey`.
 */
export function WatchTranscript({
  youtubeId,
  lines,
  timeKey,
}: {
  youtubeId: string;
  lines: readonly WatchLine[];
  timeKey: string;
}) {
  const t = useTranslations("extension.watch");
  const { time, playing, seek } = useTabTime(youtubeId);
  usePracticeTimer(timeKey, playing);
  const [showZh, setShowZh] = useState(true);
  const hasZh = useMemo(() => lines.some((line) => line.zh), [lines]);
  const current = time === null ? null : lineAt(lines, time);

  // Captions on the video itself (D300), drawn the way the learner picks
  // (D305, like Immersive Translate's subtitle settings): bilingual by
  // default; off once the learner leaves this page (practicing would show
  // the answer).
  const prefs = useSyncExternalStore(
    subscribePrefs,
    readPrefs,
    () => DEFAULT_CAPTION_PREFS,
  );
  const withWords = hasWords(lines);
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

  const listRef = useRef<HTMLOListElement>(null);
  const scrolledAt = useRef(0);
  const programmatic = useRef(false);
  useEffect(() => {
    if (current === null) return;
    if (Date.now() - scrolledAt.current < FOLLOW_PAUSE_MS) return;
    const item = listRef.current?.children[current];
    if (!(item instanceof HTMLElement)) return;
    const reduce = window.matchMedia?.(
      "(prefers-reduced-motion: reduce)",
    ).matches;
    programmatic.current = true;
    item.scrollIntoView?.({
      block: "center",
      behavior: reduce ? "auto" : "smooth",
    });
    const done = window.setTimeout(() => {
      programmatic.current = false;
    }, 800);
    return () => window.clearTimeout(done);
  }, [current]);

  useEffect(() => {
    // The learner reading ahead (or back): don't pull the list away.
    const onScroll = () => {
      if (!programmatic.current) scrolledAt.current = Date.now();
    };
    const events = ["wheel", "touchmove", "keydown"] as const;
    for (const name of events) {
      window.addEventListener(name, onScroll, { passive: true });
    }
    return () => {
      for (const name of events) window.removeEventListener(name, onScroll);
    };
  }, []);

  return (
    <section aria-labelledby="watch-title" className="space-y-4">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-2">
        <h2 id="watch-title" className="font-display text-h3">
          {t("title")}
        </h2>
        {hasZh && (
          <button
            type="button"
            aria-pressed={showZh}
            onClick={() => setShowZh((shown) => !shown)}
            className="tap text-supporting text-ink-muted underline underline-offset-4 hover:text-ink"
          >
            {showZh ? t("hideZh") : t("showZh")}
          </button>
        )}
      </div>
      <p className="text-supporting text-ink-muted">
        {time === null ? t("connecting") : t("hint")}
      </p>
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
      <ol ref={listRef} className="divide-y divide-line border-y border-line">
        {lines.map((line, index) => {
          const now = index === current;
          return (
            <li key={`${line.start}-${index}`}>
              <button
                type="button"
                aria-current={now ? "true" : undefined}
                aria-label={t("playFrom", {
                  time: formatClock(line.start),
                  text: line.en,
                })}
                onClick={() => {
                  scrolledAt.current = 0;
                  seek(line.start);
                }}
                className={`flex w-full gap-3 border-l-4 px-3 py-3 text-left transition-colors motion-reduce:transition-none ${
                  now
                    ? "border-accent bg-band"
                    : "border-transparent hover:bg-band"
                }`}
              >
                <span className="w-10 shrink-0 pt-0.5 text-supporting text-ink-muted tabular-nums">
                  {formatClock(line.start)}
                </span>
                <span className="min-w-0 space-y-1">
                  <span
                    lang="en"
                    className={`block ${now ? "font-medium text-ink" : "text-ink"}`}
                  >
                    {line.en}
                  </span>
                  {showZh && line.zh && (
                    <span className="block text-supporting text-ink-muted">
                      {line.zh}
                    </span>
                  )}
                </span>
              </button>
              {now && (line.vocab || line.grammar) && (
                // The line being said, explained (D302): its words and
                // grammar from the practice's notes.
                <div className="space-y-3 border-l-4 border-accent bg-band px-3 pb-3 pl-16 text-supporting">
                  {line.vocab && (
                    <div>
                      <h3 className="font-medium text-ink">{t("vocab")}</h3>
                      <ul className="mt-1 space-y-1">
                        {line.vocab.map((item) => (
                          <li key={item.word}>
                            <span lang="en" className="font-medium text-ink">
                              {item.word}
                            </span>{" "}
                            <span className="text-ink-muted">
                              {item.pos} {item.zh}
                            </span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                  {line.grammar && (
                    <div>
                      <h3 className="font-medium text-ink">{t("grammar")}</h3>
                      <ul className="mt-1 space-y-2">
                        {line.grammar.map((item) => (
                          <li key={item.point}>
                            <span className="font-medium text-ink">
                              {item.point}
                            </span>
                            <span className="block text-ink-muted">
                              {item.explanation}
                            </span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>
              )}
            </li>
          );
        })}
      </ol>
    </section>
  );
}
