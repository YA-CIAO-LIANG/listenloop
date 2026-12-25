"use client";

import { usePlayback } from "./usePlayback";
import { oneLineTitle } from "@/lib/titles";
import Link from "next/link";
import { useFormatter, useTranslations } from "next-intl";
import {
  Fragment,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { toLocalDate } from "@/lib/dates";
import { recordTask } from "@/lib/activity";
import { perfectSentences } from "@/lib/score-points";
import { logOfficial, logRetry, updateActivity } from "@/lib/claim-rewards";
import { passRulesOf } from "@/lib/pass-rules";
import { practiceTarget } from "@/lib/practice-target";
import type { Progress } from "@/lib/progress";
import { scoreShadowing } from "@/lib/scoring/shadowing";
import { wordDiff } from "@/lib/scoring/word-diff";
import {
  averageCoverage,
  emptySentenceRecords,
  nextUnfinished,
  recordAttempt,
  startShadowing,
  submitShadowing,
  type SentenceRecords,
  type ShadowingAttempt,
  type ShadowingDay,
} from "@/lib/shadowing";
import {
  browserLabel,
  isStuck,
  TROUBLE_ATTEMPTS,
  TROUBLE_COVERAGE,
  type TroubleAttempt,
} from "@/lib/shadowing-trouble";
import type { ProgressStore } from "@/lib/storage/progress-store";
import { reportShadowingTrouble } from "@/app/videos/shadowing-actions";
import { type PracticeMaterial } from "@/lib/practice-material";
import { Button } from "./Button";
import { ButtonLink } from "./ButtonLink";
import { PracticeSkeleton } from "./Skeleton";
import { Dialog } from "./Dialog";
import { PerfectCelebration } from "./PerfectCelebration";
import { dictationPlanOf, type DictationPlan } from "@/lib/dictation-plan";
import { WeekResult } from "./WeekResult";
import { NextDayNote } from "./NextDayNote";
import { ReportSentence } from "./ReportSentence";
import { SentenceExplanation } from "./SentenceExplanation";
import { missedPieces } from "@/lib/custom-practice/marks";
import { notesForSentence } from "@/lib/videos";
import { practiceLines } from "@/lib/extension-watch";
import { ShadowingCaptions } from "./extension/VideoCaptions";
import { PassTarget } from "./PassTarget";
import { ProgressBar } from "./ProgressBar";
import { RewardGainedNote } from "./RewardBadge";
import {
  BLOCKING_ERRORS,
  useSpeechRecognition,
  type SpeechError,
} from "./speech/useSpeechRecognition";
import { claimAndAnnounce } from "./useRewards";
import { useSentencePlayback } from "./useSentencePlayback";
import { usePracticeTimer } from "./usePracticeTimer";
import { useSentencePlayer } from "./useSentencePlayer";
import { PracticeActions, PracticeActionsSpacer } from "./PracticeActions";
import { PracticeFrame } from "./PracticeFrame";
import { HandsFreeSetting } from "./HandsFreeSetting";
import { HandsFreeStatus } from "./HandsFreeStatus";
import { useHandsFree } from "./useHandsFree";
import { HANDS_FREE_NEXT_MS, HANDS_FREE_RETRY_MS } from "@/lib/hands-free";
import { SpeedControl } from "./SpeedControl";
import type { Speed } from "@/lib/speed";
import { useStores } from "./StoresProvider";
import { logClientEvent } from "./useEventLog";

/** official: saved for the cycle. retry: extra practice, kept in memory only. */
type Mode = "official" | "retry";

/** Where the current sentence is in its play → listen → result loop. */
type Phase = "ready" | "playing" | "listening" | "result";

type LastResult = { heard: string; coverage: number; complete: boolean };

type ShadowingSessionProps = {
  video: PracticeMaterial;
  day: ShadowingDay;
  /** The plan a new practice starts with (D260); saved progress keeps its own. */
  dictationPlan?: DictationPlan;
  title: string;
  /** Start a retry right away if today's run is already done (?retry=1). */
  startInRetry?: boolean;
  /** Extra content below the practice area (intro, credits). */
  children?: ReactNode;
  /** Injected in tests; defaults to localStorage. */
  store?: ProgressStore;
  /** Injected in tests; the Server Action otherwise (D52). */
  reportTrouble?: typeof reportShadowingTrouble;
};

/** Ctrl+Space or Ctrl+Enter: replay (Ctrl+Enter is the Mac-friendly backup). */
const isReplayShortcut = (event: globalThis.KeyboardEvent) =>
  event.ctrlKey &&
  (event.key === "Enter" || event.key === " " || event.code === "Space");

/**
 * Shadowing (Days 2–6, and Day 1 or 7 without dictation, D260): "Play and shadow" plays the sentence, then listens
 * automatically and ends after a short pause. The practice's coverage
 * minimum (D92; 60% by default) or more completes
 * the sentence (missed words are underlined); otherwise try again, as often
 * as needed. Without speech recognition (unsupported, Brave, mic blocked,
 * repeated network errors), learners
 * listen, say it, and press "I said it".
 */
export function ShadowingSession({
  video,
  day,
  dictationPlan,
  title,
  startInRetry = false,
  children,
  store,
  reportTrouble = reportShadowingTrouble,
}: ShadowingSessionProps) {
  const t = useTranslations("shadowing");
  const tTarget = useTranslations("passTarget");
  const tHands = useTranslations("handsFree");
  const tHandout = useTranslations("handout");
  const tListen = useTranslations("listen");
  const format = useFormatter();
  // Audio practices can slow down or speed up (D73); videos stay at 1×.
  // Kept everywhere once set (D220).
  const [kept, changePlayback] = usePlayback();
  const speed = kept.speed;
  const setSpeed = (next: Speed) => changePlayback({ speed: next });
  const player = useSentencePlayer(video, speed, { markOnPage: true });
  usePracticeTimer(video.id, player.isPlaying);
  const watchLines = useMemo(() => practiceLines([video]), [video]);
  const speech = useSpeechRecognition();
  const stores = useStores();
  const progressStore = store ?? stores.progress;
  const [progress, setProgress] = useState<Progress | null>(null);
  const [mode, setMode] = useState<Mode>("official");
  const [retryRecords, setRetryRecords] = useState<SentenceRecords>([]);
  const [current, setCurrent] = useState(0);
  const [rawPhase, setPhase] = useState<Phase>("ready");
  const [lastResult, setLastResult] = useState<LastResult | null>(null);
  const [saveFailed, setSaveFailed] = useState(false);
  // This sentence's recent failed attempts, for the trouble dialog (D52).
  const troubleRef = useRef<TroubleAttempt[]>([]);
  const [troubleOpen, setTroubleOpen] = useState(false);
  // Each result plays its own celebration.
  const [resultCount, setResultCount] = useState(0);
  const nextRef = useRef<HTMLButtonElement>(null);
  const shadowRef = useRef<HTMLButtonElement>(null);
  // Hands-free (D125): after one tap, play → listen → next or again.
  const [handsFree] = useHandsFree();
  const [started, setStarted] = useState(false);
  const [paused, setPaused] = useState(false);
  // Back on a sentence that is already done, to replay or read it again
  // (D273): keeps the practice view open even when every sentence is done.
  const [reviewing, setReviewing] = useState(false);
  // A sentence opened from the list plays once the player is ready (D273).
  const pendingPlay = useRef<number | null>(null);

  const { sentences } = video;
  const official = progress?.days[day];
  const records: SentenceRecords =
    mode === "retry" ? retryRecords : (official?.sentences ?? []);
  const doneCount = records.filter((r) => r.done).length;
  const allDone = records.length > 0 && nextUnfinished(records) === -1;
  // A failed attempt (no speech, mic blocked…) goes back to "ready".
  const phase =
    rawPhase === "listening" && speech.status === "error" ? "ready" : rawPhase;
  const showingResult = phase === "result" && lastResult !== null;
  const practicing =
    progress !== null && (!allDone || showingResult || reviewing);
  // Done before or by this attempt: the learner can always move on (D273).
  const currentDone = records[current]?.done ?? false;
  // Errors that retrying can't fix switch to "I said it" (manual) mode.
  const notice: SpeechError | null =
    speech.error && BLOCKING_ERRORS.includes(speech.error)
      ? speech.error
      : speech.availability === "unsupported" || speech.availability === "brave"
        ? speech.availability
        : null;
  const manual = notice !== null;
  const transientError =
    phase === "ready" && speech.status === "error" && !manual
      ? speech.error
      : null;
  const playback = useSentencePlayback(player, current);
  const percent = (value: number) =>
    format.number(value, { style: "percent", maximumFractionDigits: 0 });

  async function save(next: Progress) {
    // The official day just finished: log it once, with its score (D55).
    const justFinished =
      progress !== null && !progress.days[day]?.done && next.days[day]?.done;
    try {
      await progressStore.save(next);
      setSaveFailed(false);
    } catch {
      setSaveFailed(true);
      return;
    }
    if (justFinished) {
      logClientEvent({
        type: "day_complete",
        videoId: video.id,
        day,
        score: averageCoverage(next.days[day]?.sentences ?? []),
      });
    }
    if (next.days[day]?.done) {
      const today = toLocalDate(new Date());
      // Practice history for the home calendar (kept even with rewards off).
      void updateActivity(stores.rewards, (activity) =>
        recordTask(activity, today, {
          videoId: video.id,
          week: next.week,
          day,
          perfect: perfectSentences(next.days[day], sentences),
        }),
      ).catch(() => {});
      // A finished official day earns points and today's feed.
      void claimAndAnnounce({ progress: progressStore }, logOfficial(today));
    }
  }

  /** A finished retry earns its (once a day) bonus. */
  function claimRetry() {
    void claimAndAnnounce(
      { progress: progressStore },
      logRetry(toLocalDate(new Date()), video.id),
    );
  }

  function beginRetry() {
    logClientEvent({ type: "retry", videoId: video.id, day });
    speech.reset();
    setMode("retry");
    setRetryRecords(emptySentenceRecords(sentences.length));
    setCurrent(0);
    setPhase("ready");
    setLastResult(null);
    setReviewing(false);
  }

  // Load saved progress (or start fresh) once, in the browser.
  useEffect(() => {
    let cancelled = false;
    progressStore.get(video.id).then((saved) => {
      if (cancelled) return;
      const started = startShadowing(
        saved,
        video.id,
        day,
        sentences.length,
        toLocalDate(new Date()),
        video.version,
        dictationPlan,
      );
      setProgress(started);
      // Without Day 1 dictation (D260), a practice starts with shadowing.
      if (!saved) {
        logClientEvent({ type: "practice_start", videoId: video.id, day });
      }
      if (startInRetry && started.days[day]?.done) beginRetry();
      else {
        setCurrent(
          Math.max(0, nextUnfinished(started.days[day]?.sentences ?? [])),
        );
      }
      if (started !== saved) void save(started);
    });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- load once per video/day
  }, [progressStore, video.id, day, sentences.length]);

  // Each recognition failure, once per sentence and kind (D55).
  const loggedFailures = useRef(new Set<string>());
  useEffect(() => {
    if (!speech.error) return;
    const key = `${current}:${speech.error}`;
    if (loggedFailures.current.has(key)) return;
    loggedFailures.current.add(key);
    logClientEvent({
      type: "recognition_fail",
      videoId: video.id,
      day,
      code: speech.error,
    });
  }, [speech.error, current, video.id, day]);

  // After a passing result, focus "next" so Enter continues.
  useEffect(() => {
    if (showingResult && lastResult?.complete) nextRef.current?.focus();
  }, [showingResult, lastResult]);

  // A done sentence opened from the list plays by itself (D273), once the
  // player is there (it isn't on the results view).
  const ready = player.status === "ready";
  const { playAt } = playback;
  useEffect(() => {
    if (pendingPlay.current === null || !ready || !practicing) return;
    const index = pendingPlay.current;
    pendingPlay.current = null;
    // The list row that was pressed is gone; keyboard focus goes on.
    shadowRef.current?.focus({ preventScroll: true });
    playAt(index);
  }, [ready, practicing, playAt, current]);

  // Replay shortcut while practicing (never while listening).
  const { play } = playback;
  useEffect(() => {
    if (!practicing) return;
    function onKeyDown(event: globalThis.KeyboardEvent) {
      if (!isReplayShortcut(event)) return;
      event.preventDefault();
      if (phase !== "listening") play();
    }
    window.addEventListener("keydown", onKeyDown, true);
    return () => window.removeEventListener("keydown", onKeyDown, true);
  }, [practicing, phase, play]);

  // The first sentence plays by itself once (D90), without the microphone:
  // listening starts only when the learner presses the shadow button, so
  // the permission prompt never appears on its own.
  const autoPlayed = useRef(false);
  useEffect(() => {
    if (autoPlayed.current || !ready || !practicing || showingResult) return;
    if (handsFree) return; // waits for "Start practice" (D125)
    autoPlayed.current = true;
    play();
  }, [ready, practicing, showingResult, play, handsFree]);

  // Hands-free (D125): a result moves on by itself, to the next sentence
  // when it passed or the same one again when it didn't. Stops while
  // paused, while the trouble dialog is open, and after an error (the
  // phase is back to "ready" then).
  const advance = useRef({ goNext: () => {}, retry: () => {} });
  useEffect(() => {
    advance.current = { goNext, retry: () => attempt(current) };
  });
  // A sentence already done moves on even when reading it again fell short
  // (D273). Pressing "Read again" clears the result, which cancels this.
  const autoResult = showingResult ? lastResult : null;
  const autoNext = autoResult !== null && (autoResult.complete || currentDone);
  useEffect(() => {
    if (!handsFree || !started || paused || troubleOpen || !autoResult) return;
    const timer = window.setTimeout(
      () => (autoNext ? advance.current.goNext() : advance.current.retry()),
      autoNext ? HANDS_FREE_NEXT_MS : HANDS_FREE_RETRY_MS,
    );
    return () => window.clearTimeout(timer);
  }, [handsFree, started, paused, troubleOpen, autoResult, autoNext]);

  function record(index: number, attempt: ShadowingAttempt) {
    if (!progress) return;
    if (mode === "retry") {
      const next = recordAttempt(
        retryRecords,
        index,
        attempt,
        passRulesOf(progress),
      );
      setRetryRecords(next);
      if (next !== retryRecords && nextUnfinished(next) === -1) claimRetry();
      return;
    }
    const next = submitShadowing(
      progress,
      day,
      index,
      attempt,
      toLocalDate(new Date()),
    );
    setProgress(next);
    if (next !== progress) void save(next);
  }

  /**
   * Play the sentence, then (unless in manual mode) listen automatically.
   * `listenOnly`: no playing first, straight to reading it (Joe,
   * 2026-12-26: the audio ended before they were ready to speak).
   */
  function attempt(index: number, { listenOnly = false } = {}) {
    if (index !== current) troubleRef.current = [];
    // Reading a done sentence again is practice: it never asks to skip it.
    const wasDone = records[index]?.done ?? false;
    setCurrent(index);
    setLastResult(null);
    const listen = () => {
      setPhase("listening");
      speech.start((heard) => {
        const result = scoreShadowing(
          sentences[index].en,
          heard,
          passRulesOf(progress).shadowingMin,
        );
        record(index, { coverage: result.coverage });
        setLastResult({
          heard,
          coverage: result.coverage,
          complete: result.complete,
        });
        setResultCount((count) => count + 1);
        setPhase("result");
        const tries =
          wasDone || result.coverage >= TROUBLE_COVERAGE
            ? []
            : [...troubleRef.current, { coverage: result.coverage, heard }];
        troubleRef.current = tries;
        if (isStuck(tries)) setTroubleOpen(true);
      });
    };
    if (listenOnly) {
      player.stop();
      listen();
      return;
    }
    setPhase("playing");
    // Taken elsewhere in the YouTube tab (D305): ready to play it again.
    const stopped = () => setPhase("ready");
    playback.playAt(
      index,
      () => {
        if (manual) {
          setPhase("ready");
          return;
        }
        listen();
      },
      stopped,
    );
  }

  function goNext() {
    const nextIndex = nextUnfinished(records);
    setLastResult(null);
    setPhase("ready");
    setReviewing(false);
    if (nextIndex === -1) return; // all done → results view
    attempt(nextIndex);
  }

  /**
   * Back to a sentence that is already done, from the list (D273): it
   * plays, then "Play and shadow" reads it again. The record keeps its
   * best try, so this can never make the day harder.
   */
  function openSentence(index: number) {
    speech.reset();
    player.stop();
    troubleRef.current = [];
    setCurrent(index);
    setLastResult(null);
    setPhase("ready");
    setReviewing(true);
    pendingPlay.current = index;
    window.scrollTo?.({ top: 0 });
  }

  /**
   * The trouble dialog's answer (D52): either way the attempts are
   * reported; skipping also marks the sentence done and moves on.
   */
  function resolveTrouble(skipped: boolean) {
    const attempts = troubleRef.current;
    troubleRef.current = [];
    setTroubleOpen(false);
    void reportTrouble({
      videoId: video.id,
      materialVersion: video.version ?? null,
      sentenceIndex: current,
      attempts,
      browser: browserLabel(navigator.userAgent),
      skipped,
    }).catch(() => {});
    if (!skipped) return;
    logClientEvent({ type: "sentence_skip", videoId: video.id, day });
    record(current, { skipped: true });
    const after = recordAttempt(records, current, { skipped: true });
    const nextIndex = nextUnfinished(after);
    setLastResult(null);
    setPhase("ready");
    if (nextIndex !== -1) setCurrent(nextIndex);
  }

  function markSaidIt() {
    record(current, { manual: true });
    const after = recordAttempt(records, current, { manual: true });
    const nextIndex = nextUnfinished(after);
    setLastResult(null);
    setPhase("ready");
    setReviewing(false);
    if (nextIndex === -1) return;
    setCurrent(nextIndex);
    // Hands-free without a microphone still plays the next one (D125).
    if (handsFree && started && !paused) playback.playAt(nextIndex);
  }

  /** Hands-free (D125): the one tap the browser needs for sound and mic. */
  function startPractice() {
    autoPlayed.current = true;
    setStarted(true);
    setPaused(false);
    if (manual) playback.play();
    else attempt(current);
  }

  function togglePause() {
    if (!paused) {
      setPaused(true);
      speech.reset();
      player.stop();
      if (phase === "playing" || phase === "listening") setPhase("ready");
      return;
    }
    setPaused(false);
    if (manual) playback.play();
    else if (showingResult && currentDone) goNext();
    else attempt(current);
  }

  const header = (
    <div>
      <Link
        href={`/videos/${video.id}`}
        className="tap text-supporting text-ink-muted hover:text-ink"
      >
        <span aria-hidden="true">← </span>
        <span>
          {oneLineTitle({ en: video.title, zh: video.titleZh ?? null })}
        </span>
      </Link>
      <h1 className="font-display text-h3">{title}</h1>
    </div>
  );

  const saveError = saveFailed && (
    <p role="alert" className="text-supporting text-error">
      {t("saveFailed")}
    </p>
  );

  if (!progress) {
    return (
      <>
        <div className="practice-column min-h-svh space-y-4">
          {header}
          <p role="status" className="text-ink-muted">
            {t("loading")}
          </p>
          <PracticeSkeleton audio={!!video.audioUrls} />
        </div>
        {children}
      </>
    );
  }

  // Without dictation (D260), Day 7 is shadowing and its official
  // completion is the week result (settled on finishing).
  if (
    !practicing &&
    day === 7 &&
    mode === "official" &&
    progress.status !== "in-progress"
  ) {
    return (
      <>
        <div className="practice-column space-y-4">{header}</div>
        <WeekResult video={video} progress={progress} store={progressStore} />
        {children}
      </>
    );
  }

  if (!practicing) {
    const average = averageCoverage(records);
    return (
      <>
        <div className="practice-column space-y-4">{header}</div>
        <div className="practice-column mt-8 space-y-12">
          <div className="space-y-4">
            {mode === "official" ? (
              <p className="text-supporting text-success">
                <span aria-hidden="true">✓ </span>
                {t("todayDone")}
              </p>
            ) : null}
            <RewardGainedNote />
            <p className="font-display text-h3">
              {mode === "official" ? t("complete") : t("retryComplete")}
            </p>
            <p className="text-ink-muted">
              {t("sentencesDone", {
                done: doneCount,
                total: sentences.length,
              })}
              {average !== null && (
                <> · {t("average", { score: percent(average) })}</>
              )}
            </p>
            {mode === "official" && (
              <NextDayNote videoId={video.id} day={day} progress={progress} />
            )}
            {mode === "retry" && (
              <p className="text-supporting text-ink-muted">
                {t("recordUnchanged")}
              </p>
            )}
            <div className="flex flex-wrap items-center gap-3">
              <Button variant="primary" arrow onClick={beginRetry}>
                {t("retry")}
              </Button>
              <ButtonLink
                href={`/videos/${video.id}/handout`}
                variant="secondary"
              >
                {tHandout("open")}
              </ButtonLink>
              <ButtonLink
                href={`/videos/${video.id}/listen`}
                variant="secondary"
              >
                {tListen("open")}
              </ButtonLink>
              <ButtonLink href={`/videos/${video.id}`} variant="ghost">
                {t("backToVideo")}
              </ButtonLink>
            </div>
            {saveError}
          </div>
          <RecordList video={video} records={records} onOpen={openSentence} />
        </div>
        {children}
      </>
    );
  }

  const sentence = sentences[current];
  const diff =
    showingResult && lastResult
      ? wordDiff(sentence.en, lastResult.heard).reference
      : null;
  // The passing attempt is already recorded, so nothing left means last.
  const isLast = nextUnfinished(records) === -1;

  return (
    <>
      <section className="practice-column space-y-4">
        {header}
        {mode === "retry" && (
          <p className="text-supporting text-accent-ink">{t("practiceMode")}</p>
        )}

        <div className="sticky top-0 z-10 bg-ground py-2">
          <ProgressBar
            value={doneCount}
            max={sentences.length}
            label={t("position", { n: current + 1, total: sentences.length })}
            showCount={false}
          />
        </div>
        {/* The practice's own target, in both runs (D272). */}
        <PassTarget
          videoId={video.id}
          target={practiceTarget(
            day,
            dictationPlanOf(progress),
            passRulesOf(progress),
          )}
        />

        {notice && (
          <div
            role="alert"
            className="rounded-base border border-line surface-card p-4"
          >
            <p className="text-supporting text-error">
              {t(`errors.${notice}Title` as "errors.unsupportedTitle")}
            </p>
            <p className="mt-1 text-supporting">
              {t(`errors.${notice}` as "errors.unsupported")}
            </p>
          </div>
        )}

        <div className="scroll-mt-16">
          <PracticeFrame player={player} />
        </div>
        {player.kind === "audio" && (
          <SpeedControl value={speed} onChange={setSpeed} showWeights={false} />
        )}

        {/* What was heard and the result sit right above the sentence, the
            first thing to read after an attempt (D124); the height is kept
            so the sentence doesn't jump. */}
        <div aria-live="polite" className="relative min-h-16 space-y-1">
          {handsFree ? (
            <HandsFreeStatus
              state={
                !started
                  ? "start"
                  : paused
                    ? "paused"
                    : phase === "playing"
                      ? "playing"
                      : phase === "listening"
                        ? speech.transcript
                          ? "recognizing"
                          : "listen"
                        : null
              }
            />
          ) : (
            phase === "listening" && (
              <p className="text-supporting text-accent-ink">
                <span aria-hidden="true">● </span>
                {t("listening")}
              </p>
            )
          )}
          {(phase === "listening" || showingResult) &&
            (speech.transcript || lastResult?.heard) && (
              <p className="text-ink-muted">
                {t("heard")}{" "}
                <span lang="en">{lastResult?.heard ?? speech.transcript}</span>
              </p>
            )}
          {showingResult && lastResult && (
            <p
              className={`font-medium ${
                lastResult.complete ? "text-success" : "text-ink"
              }`}
            >
              {lastResult.complete && <span aria-hidden="true">✓ </span>}
              {lastResult.complete ? `${t("passed")} · ` : ""}
              {tTarget("coverage", {
                score: percent(lastResult.coverage),
                min: percent(passRulesOf(progress).shadowingMin),
              })}
              {!lastResult.complete && (
                <> · {currentDone ? t("keptBest") : t("notYet")}</>
              )}
              {lastResult.coverage === 1 && (
                <PerfectCelebration key={resultCount} />
              )}
            </p>
          )}
          {transientError && (
            <p className="text-supporting text-error">
              {t(`errors.${transientError}`)}
            </p>
          )}
        </div>

        <div className="space-y-2">
          <p lang="en" className="text-sentence">
            {diff
              ? diff.map((word, index) => (
                  <Fragment key={index}>
                    {index > 0 && " "}
                    {word.ok ? (
                      word.text
                    ) : (
                      <span className="text-error underline decoration-2 underline-offset-4">
                        {word.text}
                        <span className="sr-only">{t("missed")}</span>
                      </span>
                    )}
                  </Fragment>
                ))
              : sentence.en}
          </p>
          {/* The meaning right under the sentence, for every material (D78). */}
          <p className="mt-1 text-supporting text-ink-muted">{sentence.zh}</p>
        </div>

        {phase === "playing" && player.paused && (
          // Paused in the YouTube tab (D305).
          <p role="status" className="text-supporting text-ink-muted">
            {t("pausedHint")}
          </p>
        )}

        <PracticeActions
          primary={
            handsFree && !started ? (
              <Button
                variant="primary"
                arrow
                disabled={player.status !== "ready"}
                onClick={startPractice}
              >
                {tHands("start")}
              </Button>
            ) : manual ? (
              <Button variant="primary" onClick={markSaidIt}>
                {t("iSaidIt")}
              </Button>
            ) : phase === "playing" && player.paused ? (
              // Paused in the YouTube tab (D305): play there to go on, or
              // start the sentence again here.
              <Button variant="primary" onClick={() => attempt(current)}>
                {t("replayPaused")}
              </Button>
            ) : phase === "playing" ? (
              <Button variant="primary" disabled>
                {t("playing")}
              </Button>
            ) : phase === "listening" ? (
              <Button variant="secondary" onClick={speech.stop}>
                {t("stop")}
              </Button>
            ) : showingResult && currentDone ? (
              <Button ref={nextRef} variant="primary" arrow onClick={goNext}>
                {isLast ? t("seeResult") : t("next")}
              </Button>
            ) : (
              <Button
                ref={shadowRef}
                variant="primary"
                disabled={player.status !== "ready"}
                onClick={() => attempt(current)}
              >
                {showingResult ? t("tryAgain") : t("playAndShadow")}
              </Button>
            )
          }
          secondary={
            // Without a microphone, "Play" then "I said it": both in the
            // phone's bottom bar, in the same place every sentence (D141).
            manual && !(handsFree && !started) ? (
              <Button
                variant="secondary"
                disabled={player.status !== "ready"}
                onClick={() => playback.play()}
              >
                {t("play")}
              </Button>
            ) : null
          }
        >
          {/* Hear it without reading after, or read it without hearing it
              first (Joe, 2026-12-26: the audio ends before they're ready). */}
          {!manual &&
            !(handsFree && !started) &&
            (phase === "ready" || phase === "result") &&
            !(showingResult && currentDone) && (
              <>
                <Button
                  variant="secondary"
                  disabled={player.status !== "ready"}
                  onClick={() => playback.play()}
                >
                  {t("hearOnly")}
                </Button>
                <Button
                  variant="secondary"
                  onClick={() => attempt(current, { listenOnly: true })}
                >
                  {t("readOnly")}
                </Button>
              </>
            )}
          {/* A sentence that is done can still be heard and read again
              (D273); the record keeps its best try. */}
          {!manual && showingResult && currentDone && (
            <>
              <Button
                variant="secondary"
                disabled={player.status !== "ready"}
                onClick={() => playback.play()}
              >
                {t("replay")}
              </Button>
              <Button
                variant="secondary"
                disabled={player.status !== "ready"}
                onClick={() => attempt(current)}
              >
                {t("readAgain")}
              </Button>
              <Button
                variant="secondary"
                onClick={() => attempt(current, { listenOnly: true })}
              >
                {t("readOnly")}
              </Button>
            </>
          )}
          {reviewing && phase === "ready" && !showingResult && (
            <Button variant="ghost" onClick={goNext}>
              {isLast ? t("seeResult") : t("resume")}
            </Button>
          )}
          {handsFree && started && (
            <Button variant="ghost" onClick={togglePause}>
              {paused ? tHands("resume") : tHands("pause")}
            </Button>
          )}
        </PracticeActions>
        <p className="text-metadata text-ink-muted pointer-coarse:hidden">
          {t("shortcuts")}
        </p>
        <HandsFreeSetting compact />
        {/* In the side panel: captions on the YouTube tab's video, the
            way the learner picks (Joe, 2026-12-26). */}
        {"remote" in player && video.youtubeId && (
          <ShadowingCaptions youtubeId={video.youtubeId} lines={watchLines} />
        )}
        {saveError}
        <div className="space-y-4 border-t border-line pt-6">
          {/* Reporting sits at the top of every sentence's notes, in the
              same place each time (D124). */}
          <div className="flex justify-end">
            <ReportSentence
              key={current}
              videoId={video.id}
              version={video.version}
              index={current}
            />
          </div>
          {/* Every practice's notes, a YouTube one's too (Joe, 2026-12-26):
              its words and grammar under the sentence, not only its
              meaning. */}
          <div>
            {/* After an attempt, the words not said are highlighted (D68). */}
            <SentenceExplanation
              en={sentence.en}
              zh={sentence.zh}
              showZh={false}
              rich={video.richNotes?.[current] ?? null}
              legacy={notesForSentence(video, current)}
              missed={
                showingResult && lastResult
                  ? missedPieces(sentence.en, lastResult.heard)
                  : null
              }
              showSentence={!!video.richNotes?.[current]?.highlights.length}
            />
          </div>
        </div>
        {troubleOpen && (
          <Dialog
            title={t("trouble.title")}
            onClose={() => resolveTrouble(false)}
          >
            <p>{t("trouble.intro", { count: TROUBLE_ATTEMPTS })}</p>
            <ul className="list-disc space-y-1 pl-5 text-supporting">
              {(["mic", "quiet", "chrome", "pace"] as const).map((tip) => (
                <li key={tip}>{t(`trouble.tips.${tip}`)}</li>
              ))}
            </ul>
            <p className="text-supporting text-ink-muted">
              {t("trouble.note")}
            </p>
            <div className="flex flex-wrap gap-3">
              <Button variant="primary" onClick={() => resolveTrouble(false)}>
                {t("trouble.retry")}
              </Button>
              <Button variant="secondary" onClick={() => resolveTrouble(true)}>
                {t("trouble.skip")}
              </Button>
            </div>
          </Dialog>
        )}
      </section>

      {children}

      <section className="practice-column mt-12">
        <RecordList
          video={video}
          records={records}
          current={current}
          onOpen={
            phase === "playing" || phase === "listening"
              ? undefined
              : openSentence
          }
        />
      </section>
      <PracticeActionsSpacer />
    </>
  );
}

function RecordList({
  video,
  records,
  current,
  onOpen,
}: {
  video: PracticeMaterial;
  records: SentenceRecords;
  current?: number;
  /** Opens a done sentence to replay or read again (D273). */
  onOpen?: (index: number) => void;
}) {
  const t = useTranslations("shadowing");
  const format = useFormatter();
  const rowClassName =
    "grid w-full grid-cols-[2rem_1fr_auto] items-baseline gap-4 py-4 text-left";
  return (
    <ol className="border-t border-line">
      {video.sentences.map((sentence, index) => {
        const record = records[index];
        const content = (
          <>
            <span className="text-metadata text-ink-muted tabular-nums">
              {String(index + 1).padStart(2, "0")}
            </span>
            <span lang="en" className={record?.done ? "" : "text-ink-muted"}>
              {sentence.en}
            </span>
            <span className="text-supporting whitespace-nowrap text-ink-muted tabular-nums">
              {record?.done && (
                <span aria-hidden="true" className="text-success">
                  ✓{" "}
                </span>
              )}
              {record?.skipped
                ? t("skippedDone")
                : record?.coverage !== null && record?.coverage !== undefined
                  ? format.number(record.coverage, {
                      style: "percent",
                      maximumFractionDigits: 0,
                    })
                  : record?.done
                    ? t("manualDone")
                    : ""}
            </span>
          </>
        );
        return (
          <li
            key={sentence.i}
            aria-current={index === current ? "step" : undefined}
            className="border-b border-line"
          >
            {record?.done && onOpen && index !== current ? (
              <button
                type="button"
                onClick={() => onOpen(index)}
                className={`${rowClassName} relative rounded-base hover:bg-ink/4`}
              >
                <span className="sr-only">{t("openSentence")} </span>
                {content}
              </button>
            ) : (
              <div className={rowClassName}>{content}</div>
            )}
          </li>
        );
      })}
    </ol>
  );
}
