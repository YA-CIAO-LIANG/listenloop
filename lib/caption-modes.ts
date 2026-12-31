import type { CaptionLine, CaptionNote, CaptionPart } from "./extension";
import type { WatchLine } from "./extension-watch";

/**
 * How the captions on the YouTube video look (D305), chosen in the side
 * panel like Immersive Translate's subtitle settings:
 * - `bilingual`: English, the Chinese under it;
 * - `en`: English only (no translation);
 * - `zh`: Chinese only (English where a line has none);
 * - `words`: English, with the Chinese of its vocabulary over each word;
 * - `explain`: both lines, then its words explained (part of speech and
 *   Chinese);
 * - `off`: none.
 * Words come from a practice's notes: a video without a practice has none,
 * so `words` and `explain` show what they can (no extra AI call).
 */
export const CAPTION_MODES = [
  "bilingual",
  "en",
  "zh",
  "words",
  "explain",
  "off",
] as const;
export type CaptionMode = (typeof CAPTION_MODES)[number];

export const CAPTION_SIZES = ["small", "medium", "large"] as const;
export type CaptionSize = (typeof CAPTION_SIZES)[number];

export type CaptionPrefs = { mode: CaptionMode; size: CaptionSize };

export const DEFAULT_CAPTION_PREFS: CaptionPrefs = {
  mode: "bilingual",
  size: "medium",
};

/** Where the choice is kept, on this device. */
export const CAPTION_PREFS_KEY = "ll-ext-captions:v2";
/** The D300 on/off switch it replaces: "off" carries over. */
export const OLD_CAPTIONS_KEY = "ll-ext-captions:v1";

function isMode(value: unknown): value is CaptionMode {
  return CAPTION_MODES.includes(value as CaptionMode);
}

function isSize(value: unknown): value is CaptionSize {
  return CAPTION_SIZES.includes(value as CaptionSize);
}

/**
 * The choice as saved: each value's place in its list, so only numbers
 * this module makes are stored.
 */
export function serializeCaptionPrefs({ mode, size }: CaptionPrefs): string {
  return JSON.stringify({
    mode: Math.max(0, CAPTION_MODES.indexOf(mode)),
    size: Math.max(0, CAPTION_SIZES.indexOf(size)),
  });
}

function pick<V>(list: readonly V[], value: unknown, fallback: V): V {
  return typeof value === "number" && Number.isInteger(value) && list[value]
    ? list[value]
    : fallback;
}

/** The saved choice, or the default; an old "off" stays off. */
export function parseCaptionPrefs(
  saved: string | null,
  old: string | null = null,
): CaptionPrefs {
  if (saved) {
    try {
      const data: unknown = JSON.parse(saved);
      if (data && typeof data === "object") {
        const { mode, size } = data as Record<string, unknown>;
        return {
          mode: isMode(mode)
            ? mode
            : pick(CAPTION_MODES, mode, DEFAULT_CAPTION_PREFS.mode),
          size: isSize(size)
            ? size
            : pick(CAPTION_SIZES, size, DEFAULT_CAPTION_PREFS.size),
        };
      }
    } catch {
      // Broken: the default.
    }
  }
  return old === "off"
    ? { ...DEFAULT_CAPTION_PREFS, mode: "off" }
    : DEFAULT_CAPTION_PREFS;
}

const WORD_CHAR = /[\p{L}\p{N}'’-]/u;

/**
 * `en` cut into parts, each vocabulary word (or phrase) found in it
 * carrying its Chinese: whole words only, case ignored, the first match
 * of each, never overlapping. Joined, the parts are `en` again.
 */
export function glossParts(
  en: string,
  vocab: readonly { word: string; zh: string }[],
): CaptionPart[] {
  const lower = en.toLowerCase();
  const found: { from: number; to: number; gloss: string }[] = [];
  // Longer words first, so "give up" wins over "give".
  const words = [...vocab]
    .filter((item) => item.word.trim() && item.zh.trim())
    .sort((a, b) => b.word.length - a.word.length);
  for (const { word, zh } of words) {
    const needle = word.trim().toLowerCase();
    let at = lower.indexOf(needle);
    while (at >= 0) {
      const to = at + needle.length;
      const whole =
        (at === 0 || !WORD_CHAR.test(en[at - 1])) &&
        (to === en.length || !WORD_CHAR.test(en[to]));
      const free = found.every((range) => to <= range.from || at >= range.to);
      if (whole && free) {
        found.push({ from: at, to, gloss: zh.trim() });
        break;
      }
      at = lower.indexOf(needle, at + 1);
    }
  }
  found.sort((a, b) => a.from - b.from);
  const parts: CaptionPart[] = [];
  let at = 0;
  for (const range of found) {
    if (range.from > at) {
      parts.push({ text: en.slice(at, range.from), gloss: null });
    }
    parts.push({ text: en.slice(range.from, range.to), gloss: range.gloss });
    at = range.to;
  }
  if (at < en.length) parts.push({ text: en.slice(at), gloss: null });
  return parts;
}

/** A line's words explained: each word, its part of speech, its Chinese. */
function explained(vocab: WatchLine["vocab"]): CaptionNote[] {
  return (vocab ?? [])
    .filter(({ word, zh }) => word.trim() && zh.trim())
    .map(({ word, pos, zh }) => ({
      word: word.trim(),
      pos: pos?.trim() || null,
      zh: zh.trim(),
    }));
}

/** The caption lines to draw on the video for `mode`. */
export function captionLines(
  lines: readonly WatchLine[],
  mode: CaptionMode,
  max: number,
): CaptionLine[] {
  if (mode === "off") return [];
  return lines.slice(0, max).map(({ start, end, en, zh, vocab }) => {
    const base = { start, end };
    switch (mode) {
      case "en":
        return { ...base, en, zh: null };
      case "zh":
        return zh ? { ...base, en: null, zh } : { ...base, en, zh: null };
      case "words":
        return {
          ...base,
          en,
          zh: null,
          parts: vocab?.length ? glossParts(en, vocab) : undefined,
        };
      case "explain": {
        const notes = explained(vocab);
        return { ...base, en, zh, notes: notes.length ? notes : undefined };
      }
      default:
        return { ...base, en, zh };
    }
  });
}

/** Whether any line has words to gloss or explain. */
export function hasWords(lines: readonly WatchLine[]): boolean {
  return lines.some((line) => (line.vocab?.length ?? 0) > 0);
}
