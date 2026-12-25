/**
 * The bilingual transcript in the extension's side panel (D281): every
 * sentence of the YouTube video in the learner's tab, the one being said
 * now highlighted. Pure helpers; the page is app/ext/youtube/[youtubeId].
 */
import { parseYouTubeTranscript } from "./draft-video";

/** One line of the transcript: English, and Chinese once there is one. */
export type WatchLine = {
  start: number;
  end: number;
  en: string;
  zh: string | null;
  /** A practice's notes on this line (D302): its words and grammar. */
  vocab?: { word: string; pos: string; zh: string }[];
  grammar?: { point: string; explanation: string }[];
};

/**
 * The practice-time key (D74) for watching a video that has no practice
 * yet: listening time (lib/practice-time.ts isListeningTimeId), never a
 * material's. With a practice, the time is the practice's own.
 */
export const watchTimeKey = (youtubeId: string) => `yt-${youtubeId}`;

/**
 * The line being said at `time` (seconds into the video): the last one
 * that has started. Between two lines the earlier stays highlighted, so
 * the highlight doesn't flicker off in every pause; null before the first.
 */
export function lineAt(
  lines: readonly WatchLine[],
  time: number,
): number | null {
  let low = 0;
  let high = lines.length - 1;
  let found: number | null = null;
  while (low <= high) {
    const middle = (low + high) >> 1;
    if (lines[middle].start <= time) {
      found = middle;
      low = middle + 1;
    } else {
      high = middle - 1;
    }
  }
  return found;
}

/**
 * The lines of a transcript YouTube shows ("0:01\nWords…", as the
 * extension reads it), English only until the video has a practice.
 */
export function transcriptLines(text: string): WatchLine[] {
  return parseYouTubeTranscript(text)
    .filter((cue) => cue.text.trim() !== "")
    .map((cue) => ({
      start: cue.start,
      end: cue.end,
      en: cue.text.trim(),
      zh: null,
    }));
}

/**
 * The transcript of a video with practices: the one with the most
 * sentences (a film cut into parts has its full version too), in order.
 */
export function practiceLines(
  practices: readonly {
    sentences: readonly {
      i?: number;
      start: number;
      end: number;
      en: string;
      zh?: string | null;
    }[];
    otherLanguage?: readonly {
      start: number;
      end: number;
      en: string;
      zh?: string | null;
    }[];
    vocab?: readonly {
      sentence: number;
      word: string;
      pos: string;
      zh: string;
    }[];
    grammar?: readonly {
      sentence: number;
      point: string;
      explanation: string;
    }[];
  }[],
): WatchLine[] {
  const longest = [...practices].sort(
    (a, b) => b.sentences.length - a.sentences.length,
  )[0];
  if (!longest) return [];
  // Each practiced line with its notes (D302), by its sentence index.
  const notes = (i: number | undefined) => {
    if (i === undefined) return {};
    const vocab = (longest.vocab ?? [])
      .filter((v) => v.sentence === i)
      .map(({ word, pos, zh }) => ({ word, pos, zh }));
    const grammar = (longest.grammar ?? [])
      .filter((g) => g.sentence === i)
      .map(({ point, explanation }) => ({ point, explanation }));
    return {
      ...(vocab.length > 0 ? { vocab } : {}),
      ...(grammar.length > 0 ? { grammar } : {}),
    };
  };
  // A bilingual video's other language (D301) is shown, not practiced.
  return [
    ...longest.sentences.map((s) => ({
      start: s.start,
      end: s.end,
      en: s.en,
      zh: s.zh ?? null,
      ...notes(s.i),
    })),
    ...(longest.otherLanguage ?? []).map((s) => ({
      start: s.start,
      end: s.end,
      en: s.en,
      zh: s.zh ?? null,
    })),
  ].sort((a, b) => a.start - b.start);
}

/** "1:05", or "1:02:03" past an hour: how YouTube writes a line's time. */
export function formatClock(seconds: number): string {
  const whole = Math.max(0, Math.floor(seconds));
  const h = Math.floor(whole / 3600);
  const m = Math.floor((whole % 3600) / 60);
  const s = String(whole % 60).padStart(2, "0");
  return h > 0 ? `${h}:${String(m).padStart(2, "0")}:${s}` : `${m}:${s}`;
}
