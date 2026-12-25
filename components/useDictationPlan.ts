"use client";

import {
  createContext,
  useCallback,
  useContext,
  useSyncExternalStore,
} from "react";
import {
  DICTATION_PLAN_KEY,
  parseStoredPlan,
  type DictationPlan,
} from "@/lib/dictation-plan";
import type { PassRules } from "@/lib/pass-rules";
import { settingsChanged } from "@/lib/personal-settings";

const EVENT = "ll-dictation-plan";

function subscribe(onChange: () => void) {
  window.addEventListener(EVENT, onChange);
  window.addEventListener("storage", onChange);
  return () => {
    window.removeEventListener(EVENT, onChange);
    window.removeEventListener("storage", onChange);
  };
}

function read(): DictationPlan | null {
  try {
    return parseStoredPlan(window.localStorage.getItem(DICTATION_PLAN_KEY));
  } catch {
    return null;
  }
}

/**
 * The dictation plan chosen for practices not started yet (D260), or null
 * when none was chosen (the default applies); null on the server. The
 * setter is heard by every open component.
 */
export function usePreferredPlan(): [
  DictationPlan | null,
  (plan: DictationPlan) => void,
] {
  const plan = useSyncExternalStore(subscribe, read, () => null);
  const set = useCallback((next: DictationPlan) => {
    try {
      window.localStorage.setItem(DICTATION_PLAN_KEY, next);
      settingsChanged();
    } catch {
      // Storage blocked: the choice lasts until the page closes.
    }
    window.dispatchEvent(new Event(EVENT));
  }, []);
  return [plan, set];
}

/**
 * The open day's dictation plan, provided by DayGate once progress has
 * loaded, so the day shows dictation or shadowing (D260).
 */
export const DayPlanContext = createContext<DictationPlan | null>(null);

export function useDayPlan(): DictationPlan | null {
  return useContext(DayPlanContext);
}

/**
 * The open day's pass rules (D92), provided by DayGate with the plan, so
 * the intro names the practice's own threshold (D293); null outside a day.
 */
export const DayRulesContext = createContext<PassRules | null>(null);

export function useDayRules(): PassRules | null {
  return useContext(DayRulesContext);
}
