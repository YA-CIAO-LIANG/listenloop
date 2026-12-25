import type { BackCheckInput } from "@/lib/writing/back-check/types";
import type { ChatTurnInput } from "@/lib/writing/chat/types";
import type { CompositionPrompt } from "@/lib/custom-practice/generation";
import type { WritingReviewInput } from "@/lib/writing/prompts";
import type { RewriteInput } from "@/lib/writing/rewrite/types";
import type { TokenPrice } from "./pricing";

/**
 * The provider interfaces for the paid APIs (docs/decisions.md D6, D20).
 * Features call these, never a vendor SDK, so the vendor can change and
 * tests can use the fakes in ./fake.ts without calling any API.
 */

export const VOICE_GENDERS = ["female", "male"] as const;
export type VoiceGender = (typeof VOICE_GENDERS)[number];

/** American, British, Australian, and Indian English. */
export const VOICE_ACCENTS = ["us", "gb", "au", "in"] as const;
export type VoiceAccent = (typeof VOICE_ACCENTS)[number];

export type Voice = { gender: VoiceGender; accent: VoiceAccent };

/** A stable id for a voice, e.g. "us-female"; stored on practices. */
export function voiceId(voice: Voice): string {
  return `${voice.accent}-${voice.gender}`;
}

export function parseVoiceId(id: string): Voice | null {
  const parts = id.split("-");
  if (parts.length !== 2) return null;
  const [accent, gender] = parts;
  if (
    !(VOICE_ACCENTS as readonly string[]).includes(accent) ||
    !(VOICE_GENDERS as readonly string[]).includes(gender)
  ) {
    return null;
  }
  return { accent: accent as VoiceAccent, gender: gender as VoiceGender };
}

/** Languages of practice text: English, and Chinese (handouts: Traditional). */
export type TextLanguage = "en" | "zh-Hant";

/**
 * What one provider call used (D38), from the provider's own count where
 * it gives one; logged and charged against the daily cost limit.
 */
export type CallUsage = {
  inputTokens: number;
  /** Output tokens, thinking or reasoning included. */
  outputTokens: number;
  /** Characters sent: the text (speech) or the input (language). */
  chars: number;
  /** Estimated from lib/ai/pricing.ts. */
  costUsd: number;
};

/** A provider's answer and what it cost. */
export type Billed<T> = { value: T; usage: CallUsage };

/**
 * Translation and teaching notes (D27, D28): one language model does
 * all of it. Results are cached by content, so `id` names the provider,
 * model, and prompt version; change it when the output would change.
 */
/**
 * A free check that a provider's key and settings work (D49), for the
 * "Test connection" button on /admin/usage: no text is sent and nothing
 * is billed. `status` and `code` are what the provider answered.
 */
export type ConnectionCheck = { ok: boolean; status?: number; code?: string };

export interface LanguageProvider {
  /** A free connection check (D49); providers without one can't be tested. */
  checkConnection?(): Promise<ConnectionCheck>;
  readonly id: string;
  /** For the worst-case reservation before each call (lib/ai/budgets.ts). */
  readonly price: TokenPrice;
  /** Translates each text; the result has the same length and order. */
  translate(
    texts: readonly string[],
    languages: {
      from: TextLanguage;
      to: TextLanguage;
      /** YouTube captions (D303): a line that isn't language is UNCLEAR_LINE. */
      flagUnclear?: boolean;
    },
  ): Promise<Billed<string[]>>;
  /**
   * Vocabulary and grammar notes for English `sentences`, shaped like a
   * built-in video's vocab and grammar, with `sentence` indexes into the
   * given list. Unchecked: lib/custom-practice/notes.ts validates it.
   */
  annotate(sentences: readonly string[]): Promise<Billed<unknown>>;
  /**
   * Splits each line of a text into practice sentences by meaning (e+ 4):
   * one list of pieces per line, in order. Unchecked:
   * lib/custom-practice/split.ts makes sure it only cut the text.
   */
  segment(
    lines: readonly string[],
    language: "en" | "zh",
  ): Promise<Billed<unknown>>;
  /**
   * New English practice text (e+ 5): `{ title, lines }`. Unchecked:
   * lib/custom-practice/generation.ts checks it.
   */
  compose(prompt: CompositionPrompt): Promise<Billed<unknown>>;
  /**
   * A one-sentence Traditional Chinese subtitle for a library card (D71):
   * `{ subtitle }`. Unchecked: lib/custom-practice/subtitle.ts checks it.
   */
  describe(material: DescribeInput): Promise<Billed<unknown>>;
  /**
   * The practice text rewritten by the learner's instruction (D96, D123):
   * `{ status, reason, lines }`, status being "changed", "unchanged", or
   * "refused"; unchanged sentences kept exactly. Unchecked:
   * lib/custom-practice/revise.ts checks it.
   */
  revise(input: RevisionInput): Promise<Billed<unknown>>;
  /**
   * A news story for learners, in its own words, from a news release's
   * facts (D100): `{ title, titleZh, subtitle, lines }`. Unchecked:
   * checkGeneratedText checks it like composed text.
   */
  rewriteNews(input: NewsInput): Promise<Billed<unknown>>;
  /**
   * A second look at sentence translations (D115): for each English and
   * Chinese pair, whether the Chinese is right, and if not, what's wrong:
   * `{ items: [{ i, ok, issue }] }`, i being the pair's index. Unchecked: parseAudit in
   * lib/official-audit.ts checks it. Only the quality audit uses it.
   */
  auditTranslations(input: AuditInput): Promise<Billed<unknown>>;
  /**
   * Feedback on a learner's essay (WritingLoop, D187): scores, the main
   * issues, strengths. Optional: a provider without it can't review.
   */
  reviewWriting?(input: WritingReviewInput): Promise<Billed<unknown>>;
  /**
   * The chat partner's next turn (WritingLoop chat, D197): a reply and a
   * quiet correction in one call. Optional like reviewWriting.
   */
  chatTurn?(input: ChatTurnInput): Promise<Billed<unknown>>;
  /**
   * Back-translation answers judged (extra practice, D200): meaning,
   * grammar, a better way, why: `{ items: [{ i, meaning, grammar,
   * better, why }] }`. Unchecked: lib/writing/back-check/clean.ts.
   */
  checkBack?(input: BackCheckInput): Promise<Billed<unknown>>;
  /**
   * Day 1's essay rewritten in correct English at a level, or a step
   * easier or harder (WritingLoop, D218): `{ declined, items: [{ i,
   * revised, why, zh }] }`. Unchecked: lib/writing/rewrite/clean.ts
   * checks it. Optional like reviewWriting.
   */
  rewriteEssay?(input: RewriteInput): Promise<Billed<unknown>>;
}

/** Sentence pairs to check (D115). */
export type AuditInput = { pairs: { en: string; zh: string }[] };

/** The facts a news material is rewritten from (D100). */
export type NewsInput = {
  headline: string;
  /** The release's own summary, plain text. */
  summary: string;
  source: string;
  /** A general level prompt (lib/categories.ts LEVEL_PROMPTS). */
  level: string;
  words: number;
};

/** What a revision (D96) works from. */
export type RevisionInput = {
  /** The English sentences now, in order. */
  lines: string[];
  /** What to change, in the learner's words (any language). */
  instruction: string;
  /** A dialogue keeps alternating turns. */
  format: "dialogue" | "monologue";
};

/**
 * What a subtitle (D71) and the missing title (D83) are written from: the
 * title, the text's beginning, and the titles the learner typed.
 */
export type DescribeInput = {
  title: string;
  text: string;
  /** Typed English title, kept as is; only when given. */
  titleEn?: string;
  /** Typed Chinese title, kept as is; only when given. */
  titleZh?: string;
};

/**
 * A provider call that failed for a reason worth telling apart: "busy"
 * (rate-limited, try again later) or "config" (bad key, API not enabled).
 * `usage` is set when the provider still charged for it (e.g. an answer
 * cut off at the output cap).
 */
/**
 * What the provider answered, for the usage log (D49): the HTTP status and
 * the provider's short error code ("DeploymentNotFound", "timeout"), never
 * a key or the text sent.
 */
export type ProviderErrorDetail = { status?: number; code?: string };

export class ProviderError extends Error {
  constructor(
    /** filtered: a safety filter or the model refused the content (D123). */
    readonly code: "busy" | "config" | "failed" | "filtered",
    message: string,
    readonly usage?: CallUsage,
    readonly detail: ProviderErrorDetail = {},
  ) {
    super(message);
    this.name = "ProviderError";
  }
}

export type SpeechAudio = {
  data: Uint8Array;
  mimeType: "audio/mpeg" | "audio/wav";
};

export interface SpeechProvider {
  /**
   * Names the provider and its settings in the audio cache key, so files
   * from another provider (e.g. the fake's silence) are never reused.
   * Change it when the output would change.
   */
  readonly id: string;
  /** Reads `text` aloud in English with `voice`. */
  synthesize(text: string, voice: Voice): Promise<Billed<SpeechAudio>>;
  /** A free connection check (D49); providers without one can't be tested. */
  checkConnection?(): Promise<ConnectionCheck>;
}

/** What speech to text heard in one piece of a recording (D130). */
export type Heard = {
  /** With punctuation; "" when nothing was said (silence, noise). */
  text: string;
  /** Where the speech starts in the piece, in seconds. */
  offset: number;
  /** How long it lasts, in seconds. */
  duration: number;
};

/** Speech to text for uploaded recordings (D130). */
export interface TranscribeProvider {
  /** Logged as the provider. */
  readonly id: string;
  /** What's said in `wav` (16 kHz mono PCM), `seconds` long. */
  transcribe(wav: Uint8Array, seconds: number): Promise<Billed<Heard>>;
  /** A free connection check (D49). */
  checkConnection?(): Promise<ConnectionCheck>;
}

export type AiProviders = {
  language: LanguageProvider;
  speech: SpeechProvider;
  /** Absent when speech to text isn't set up (D130). */
  transcribe?: TranscribeProvider;
};
