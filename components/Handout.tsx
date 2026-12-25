"use client";

import { useTranslations } from "next-intl";
import { useSyncExternalStore, type ReactNode } from "react";
import {
  markQuote,
  markSentence,
  missedPieces,
  touchesMissed,
} from "@/lib/custom-practice/marks";
import type { RichNotes } from "@/lib/custom-practice/rich-notes";
import type { PracticeMaterial } from "@/lib/practice-material";
import { useDay1Answers } from "./HandoutGate";
import { MarkLegend, Mark } from "./Mark";
import { Marked } from "./SentenceExplanation";
import { VideoAttribution } from "./VideoAttribution";
import {
  DEFAULT_HANDOUT_PREFS,
  HANDOUT_FIELDS,
  HANDOUT_LAYOUTS,
  HANDOUT_PREFS_KEY,
  parseHandoutPrefs,
  serializeHandoutPrefs,
  type HandoutPrefs,
} from "@/lib/handout-prefs";
import { SegmentedControl } from "./SegmentedControl";

/** The handout's layout and parts (D306), kept on this device. */
const PREFS_EVENT = "ll-handout";
let cachedSaved: string | null | undefined;
let cachedPrefs: HandoutPrefs = DEFAULT_HANDOUT_PREFS;

function readPrefs(): HandoutPrefs {
  try {
    const saved = window.localStorage.getItem(HANDOUT_PREFS_KEY);
    if (saved !== cachedSaved) {
      cachedSaved = saved;
      cachedPrefs = parseHandoutPrefs(saved);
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

function writePrefs(prefs: HandoutPrefs) {
  try {
    window.localStorage.setItem(
      HANDOUT_PREFS_KEY,
      serializeHandoutPrefs(prefs),
    );
  } catch {
    // Private mode: nothing kept.
  }
  window.dispatchEvent(new Event(PREFS_EVENT));
}

/**
 * Bilingual handout: each English sentence with its Chinese below, a
 * vocabulary table, grammar points, and the video credit. Print-friendly:
 * items never split across pages; the vocabulary rows keep four columns on
 * paper and stack on narrow screens.
 *
 * For review (D68), the words misheard on Day 1 this week are marked with
 * the highlighter in the sentences, and so are the words and grammar
 * points they belong to; each sentence's key words get the "key" mark.
 * Version 2 notes (D67) add each hard sentence's chunks, the sounds that
 * are hard to hear, IPA, and examples with their Chinese.
 */
export function Handout({ video }: { video: PracticeMaterial }) {
  const t = useTranslations("handout");
  const tExplain = useTranslations("explain");
  const answers = useDay1Answers();
  const missedOf = (i: number) => {
    const answer = answers?.[i];
    return typeof answer === "string"
      ? missedPieces(video.sentences[i].en, answer)
      : new Set<number>();
  };
  const missed = video.sentences.map((_, i) => missedOf(i));
  const rich = video.richNotes ?? [];
  const anyMissed = missed.some((m) => m.size > 0);
  const anyKey = rich.some((notes) => (notes?.highlights.length ?? 0) > 0);
  const richVocab = rich.flatMap((notes, i) =>
    (notes?.vocab ?? []).map((item) => ({ ...item, sentence: i })),
  );
  const richGrammar = rich.flatMap((notes, i) =>
    (notes?.grammar ?? []).map((point) => ({ ...point, sentence: i })),
  );
  const vocabMissed = (sentence: number, quote: string) =>
    touchesMissed(video.sentences[sentence].en, quote, missed[sentence]);
  const prefs = useSyncExternalStore(
    subscribePrefs,
    readPrefs,
    () => DEFAULT_HANDOUT_PREFS,
  );
  const { fields } = prefs;
  const bySentence = prefs.layout === "bySentence";
  const useRich = richVocab.length > 0;
  const useRichGrammar = richGrammar.length > 0;

  const richVocabRow = (item: (typeof richVocab)[number]) => (
    <div
      role="row"
      key={`${item.sentence}:${item.term}`}
      className="grid break-inside-avoid gap-1 border-b border-line py-3 split:grid-cols-[9rem_5rem_9rem_1fr] split:gap-4 print:grid-cols-[8rem_3rem_7rem_1fr] print:gap-3"
    >
      <span role="cell" lang="en">
        <span className="font-medium">
          {vocabMissed(item.sentence, item.inSentence || item.term) ? (
            <Mark kind="miss">{item.term}</Mark>
          ) : (
            item.term
          )}
        </span>
        {fields.ipa && item.ipa && (
          <span className="block text-supporting text-ink-muted">
            {item.ipa}
          </span>
        )}
      </span>
      <span role="cell" lang="en" className="text-supporting text-ink-muted">
        {item.pos}
      </span>
      <span role="cell">
        {item.zh}
        {item.collocations.length > 0 && (
          <span lang="en" className="block text-supporting text-ink-muted">
            {item.collocations.join(" · ")}
          </span>
        )}
      </span>
      <span role="cell" className="text-supporting text-ink-muted">
        {fields.examples &&
          item.examples.map((example) => (
            <span key={example.en} className="block">
              <span lang="en">{example.en}</span>
              <span className="block">{example.zh}</span>
            </span>
          ))}
      </span>
    </div>
  );

  const legacyVocabRow = (item: PracticeMaterial["vocab"][number]) => (
    <div
      role="row"
      key={item.word}
      className="grid break-inside-avoid gap-1 border-b border-line py-3 split:grid-cols-[9rem_5rem_9rem_1fr] split:gap-4 print:grid-cols-[8rem_3rem_7rem_1fr] print:gap-3"
    >
      <span role="cell" lang="en" className="font-medium">
        {vocabMissed(item.sentence, item.word) ? (
          <Mark kind="miss">{item.word}</Mark>
        ) : (
          item.word
        )}
      </span>
      <span role="cell" lang="en" className="text-supporting text-ink-muted">
        {item.pos}
      </span>
      <span role="cell">{item.zh}</span>
      <span role="cell" lang="en" className="text-supporting text-ink-muted">
        {fields.examples && item.example}
      </span>
    </div>
  );

  const richGrammarItem = (point: (typeof richGrammar)[number]) => (
    <li key={`${point.sentence}:${point.point}`} className="break-inside-avoid">
      <p lang="en" className="font-display text-h3">
        {point.quote && vocabMissed(point.sentence, point.quote) ? (
          <Mark kind="miss">{point.point}</Mark>
        ) : (
          point.point
        )}
      </p>
      <p className="mt-1">{point.explanation}</p>
      {point.quote && (
        <p className="mt-1 text-supporting text-ink-muted">
          {tExplain("inThisSentence")}{" "}
          <span lang="en">
            <Marked
              segments={markQuote(
                video.sentences[point.sentence].en,
                point.quote,
                missed[point.sentence],
              )}
            />
          </span>
        </p>
      )}
      {fields.examples &&
        point.examples.map((example) => (
          <p key={example.en} className="mt-1 text-supporting text-ink-muted">
            <span className="sr-only">{t("example")}: </span>
            <span lang="en">{example.en}</span> {example.zh}
          </p>
        ))}
      {point.pitfall && (
        <p className="mt-1 text-supporting text-ink-muted">
          {tExplain("pitfall")} {point.pitfall}
        </p>
      )}
    </li>
  );

  const legacyGrammarItem = (point: PracticeMaterial["grammar"][number]) => (
    <li key={point.point} className="break-inside-avoid">
      <p lang="en" className="font-display text-h3">
        {point.point}
      </p>
      <p className="mt-1">{point.explanation}</p>
      {fields.examples && (
        <p className="mt-1 text-supporting text-ink-muted">
          <span className="sr-only">{t("example")}: </span>
          <span lang="en">{point.example}</span>
        </p>
      )}
    </li>
  );

  /** A sentence's own words and grammar, under it (bySentence, D306). */
  const sentenceNotes = (i: number) => {
    const vocabRows =
      fields.vocab &&
      (useRich
        ? richVocab.filter((item) => item.sentence === i).map(richVocabRow)
        : video.vocab
            .filter((item) => item.sentence === i)
            .map(legacyVocabRow));
    const grammarItems =
      fields.grammar &&
      (useRichGrammar
        ? richGrammar
            .filter((point) => point.sentence === i)
            .map(richGrammarItem)
        : video.grammar
            .filter((point) => point.sentence === i)
            .map(legacyGrammarItem));
    return (
      <>
        {vocabRows && vocabRows.length > 0 && (
          <div
            role="table"
            aria-label={t("vocab")}
            className="mt-3 border-t border-line"
          >
            {vocabRows}
          </div>
        )}
        {grammarItems && grammarItems.length > 0 && (
          <ol aria-label={t("grammar")} className="mt-3 space-y-4">
            {grammarItems}
          </ol>
        )}
      </>
    );
  };

  return (
    <div className="space-y-12 print:space-y-8">
      <HandoutSettings prefs={prefs} />
      <HandoutSection title={t("sentences")}>
        {(anyMissed || anyKey) && (
          <div className="mb-6 space-y-1">
            <MarkLegend
              kinds={[
                ...(anyMissed ? (["miss"] as const) : []),
                ...(anyKey ? (["key"] as const) : []),
              ]}
            />
            {anyMissed && (
              <p className="text-supporting text-ink-muted">{t("marksNote")}</p>
            )}
          </div>
        )}
        <ol className="space-y-5">
          {video.sentences.map((sentence) => {
            const notes: RichNotes | null = rich[sentence.i] ?? null;
            return (
              <li
                key={sentence.i}
                className="grid break-inside-avoid grid-cols-[2rem_1fr] gap-x-3"
              >
                <span className="pt-1 text-metadata text-ink-muted tabular-nums">
                  {String(sentence.i + 1).padStart(2, "0")}
                </span>
                <div>
                  <p lang="en" className="text-sentence">
                    <Marked
                      segments={markSentence(
                        sentence.en,
                        missed[sentence.i],
                        notes?.highlights.map((h) => h.text) ?? [],
                      )}
                    />
                  </p>
                  {fields.zh && (
                    <p className="mt-1 text-supporting text-ink-muted">
                      {sentence.zh}
                    </p>
                  )}
                  {fields.chunks && notes && notes.chunks.length > 0 && (
                    <ol className="mt-2 space-y-1 text-supporting">
                      {notes.chunks.map((chunk, k) => (
                        <li key={k}>
                          <span className="text-ink-muted">
                            ［{tExplain(`roles.${chunk.role}`)}］
                          </span>{" "}
                          <span lang="en">
                            <Marked
                              segments={markQuote(
                                sentence.en,
                                chunk.text,
                                missed[sentence.i],
                              )}
                            />
                          </span>{" "}
                          <span className="text-ink-muted">{chunk.zh}</span>
                        </li>
                      ))}
                    </ol>
                  )}
                  {fields.connected && notes && notes.connected.length > 0 && (
                    <p className="mt-2 text-supporting text-ink-muted">
                      {tExplain("connectedTitle")}：
                      {notes.connected.map((item, k) => (
                        <span key={k}>
                          {k > 0 && "；"}
                          <span lang="en" className="text-ink">
                            <Marked
                              segments={markQuote(
                                sentence.en,
                                item.text,
                                missed[sentence.i],
                              )}
                            />
                          </span>{" "}
                          {tExplain("soundsLike", { sound: item.soundsLike })}
                        </span>
                      ))}
                    </p>
                  )}
                  {bySentence && sentenceNotes(sentence.i)}
                </div>
              </li>
            );
          })}
        </ol>
      </HandoutSection>

      {!bySentence &&
        fields.vocab &&
        (useRich ? (
          <HandoutSection title={t("vocab")}>
            <div role="table" aria-label={t("vocab")}>
              <VocabHeader />
              {richVocab.map(richVocabRow)}
            </div>
          </HandoutSection>
        ) : (
          video.vocab.length > 0 && (
            <HandoutSection title={t("vocab")}>
              <div role="table" aria-label={t("vocab")}>
                <VocabHeader />
                {video.vocab.map(legacyVocabRow)}
              </div>
            </HandoutSection>
          )
        ))}

      {!bySentence &&
        fields.grammar &&
        (useRichGrammar ? (
          <HandoutSection title={t("grammar")}>
            <ol className="space-y-6">{richGrammar.map(richGrammarItem)}</ol>
          </HandoutSection>
        ) : (
          video.grammar.length > 0 && (
            <HandoutSection title={t("grammar")}>
              <ol className="space-y-6">
                {video.grammar.map(legacyGrammarItem)}
              </ol>
            </HandoutSection>
          )
        ))}

      {video.attribution && (
        <VideoAttribution
          attribution={video.attribution}
          className="break-inside-avoid border-t border-line pt-6"
        />
      )}
    </div>
  );
}

/** Layout and parts of the handout (D306); not printed. */
function HandoutSettings({ prefs }: { prefs: HandoutPrefs }) {
  const t = useTranslations("handout.settings");
  return (
    <section
      aria-labelledby="handout-settings"
      className="space-y-3 border-y border-line py-4 print:hidden"
    >
      <h2 id="handout-settings" className="text-supporting font-medium">
        {t("title")}
      </h2>
      <SegmentedControl
        legend={t("layoutLegend")}
        value={prefs.layout}
        options={HANDOUT_LAYOUTS.map((layout) => ({
          value: layout,
          label: t(`layouts.${layout}`),
        }))}
        onChange={(layout) => writePrefs({ ...prefs, layout })}
        optionWidthClassName="min-w-20"
      />
      <fieldset className="flex flex-wrap gap-x-5 gap-y-2">
        <legend className="mb-1 text-supporting text-ink-muted">
          {t("fieldsLegend")}
        </legend>
        {HANDOUT_FIELDS.map((field) => (
          <label
            key={field}
            className="flex cursor-pointer items-center gap-2 text-supporting pointer-coarse:min-h-11"
          >
            <input
              type="checkbox"
              checked={prefs.fields[field]}
              onChange={(event) =>
                writePrefs({
                  ...prefs,
                  fields: { ...prefs.fields, [field]: event.target.checked },
                })
              }
              className="size-4 shrink-0 accent-accent pointer-coarse:size-5"
            />
            {t(`fields.${field}`)}
          </label>
        ))}
      </fieldset>
    </section>
  );
}

function VocabHeader() {
  const t = useTranslations("handout");
  return (
    <div
      role="row"
      className="hidden border-b border-line pb-2 text-metadata tracking-widest text-ink-muted uppercase split:grid split:grid-cols-[9rem_5rem_9rem_1fr] split:gap-4 print:grid print:grid-cols-[8rem_3rem_7rem_1fr] print:gap-3"
    >
      <span role="columnheader">{t("columns.word")}</span>
      <span role="columnheader">{t("columns.pos")}</span>
      <span role="columnheader">{t("columns.meaning")}</span>
      <span role="columnheader">{t("columns.example")}</span>
    </div>
  );
}

function HandoutSection({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) {
  return (
    <section>
      <h2 className="mb-6 font-display text-h2 print:mb-4">{title}</h2>
      {children}
    </section>
  );
}
