"use client";

import { useTranslations } from "next-intl";
import {
  createContext,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";
import { isHandoutUnlocked } from "@/lib/cycle";
import { toLocalDate } from "@/lib/dates";
import { PRINT_PARAM, printRoute } from "@/lib/print-handout";
import type { ProgressStore } from "@/lib/storage/progress-store";
import { Button } from "./Button";
import { ButtonLink } from "./ButtonLink";
import { useStores } from "./StoresProvider";

/**
 * This week's Day 1 answers, for marking what was misheard in the
 * handout (D68); null when there are none.
 */
const Day1AnswersContext = createContext<readonly (string | null)[] | null>(
  null,
);

export function useDay1Answers(): readonly (string | null)[] | null {
  return useContext(Day1AnswersContext);
}

type HandoutGateProps = {
  videoId: string;
  /** The handout itself; shown once Day 1 is done. */
  children: ReactNode;
  /** Injected in tests; defaults to localStorage. */
  store?: ProgressStore;
};

/**
 * Shows the handout only after the official Day 1 dictation is done (in any
 * week, so repeating a week keeps it open), so learners listen before
 * reading the transcript. Progress lives in the
 * browser, so this is a soft gate checked on the client.
 */
export function HandoutGate({ videoId, children, store }: HandoutGateProps) {
  const t = useTranslations("handout");
  const stores = useStores();
  const progressStore = store ?? stores.progress;
  const [state, setState] = useState<"loading" | "locked" | "open">("loading");
  const [answers, setAnswers] = useState<readonly (string | null)[] | null>(
    null,
  );

  useEffect(() => {
    let cancelled = false;
    progressStore
      .get(videoId)
      .then((progress) => {
        if (cancelled) return;
        setAnswers(progress?.days[1]?.answers ?? null);
        setState(isHandoutUnlocked(progress) ? "open" : "locked");
      })
      .catch(() => {
        if (!cancelled) setState("locked");
      });
    return () => {
      cancelled = true;
    };
  }, [progressStore, videoId]);

  const [inAppHint, setInAppHint] = useState(false);
  const [copied, setCopied] = useState(false);

  // Opened from a frame to print (D308): the dialog opens on arrival,
  // and the query is dropped so a reload doesn't print again.
  useEffect(() => {
    if (state !== "open") return;
    const url = new URL(window.location.href);
    if (!url.searchParams.has(PRINT_PARAM)) return;
    url.searchParams.delete(PRINT_PARAM);
    window.history.replaceState(window.history.state, "", url);
    const timer = window.setTimeout(() => window.print(), 300);
    return () => window.clearTimeout(timer);
  }, [state]);

  const savePdf = () => {
    const route = printRoute(navigator.userAgent, window.self !== window.top);
    if (route === "print") {
      window.print();
    } else if (route === "newTab") {
      const url = new URL(window.location.href);
      url.searchParams.set(PRINT_PARAM, "1");
      window.open(url, "_blank", "noopener");
    } else {
      setInAppHint(true);
    }
  };

  const copyLink = () => {
    navigator.clipboard
      ?.writeText(window.location.href)
      .then(() => setCopied(true))
      .catch(() => {});
  };

  if (state === "loading") {
    return (
      <p role="status" className="text-ink-muted">
        {t("loading")}
      </p>
    );
  }

  if (state === "locked") {
    return (
      <div className="space-y-4">
        <p className="max-w-reading">{t("locked")}</p>
        <ButtonLink href={`/videos/${videoId}/day/1`} variant="primary" arrow>
          {t("goDay1")}
        </ButtonLink>
      </div>
    );
  }

  return (
    <div className="space-y-8 print:space-y-6">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 print:hidden">
        <Button variant="primary" onClick={savePdf}>
          {t("print")}
        </Button>
        <span className="text-supporting text-ink-muted">{t("printHint")}</span>
      </div>
      {inAppHint && (
        <div
          role="status"
          className="flex flex-wrap items-center gap-x-4 gap-y-2 print:hidden"
        >
          <p className="max-w-reading text-supporting">{t("inAppHint")}</p>
          <Button variant="secondary" onClick={copyLink}>
            {copied ? t("copied") : t("copyLink")}
          </Button>
        </div>
      )}
      <p className="text-metadata text-ink-muted">
        {t("generated", { date: toLocalDate(new Date()) })}
      </p>
      <Day1AnswersContext.Provider value={answers}>
        {children}
      </Day1AnswersContext.Provider>
    </div>
  );
}
