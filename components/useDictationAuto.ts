"use client";

import { settingsChanged } from "@/lib/personal-settings";
import { useCallback, useSyncExternalStore } from "react";
import { DICTATION_AUTO_KEY, readDictationAuto } from "@/lib/hands-free";

const EVENT = "ll-dictation-auto";

function subscribe(onChange: () => void) {
  window.addEventListener(EVENT, onChange);
  window.addEventListener("storage", onChange);
  return () => {
    window.removeEventListener(EVENT, onChange);
    window.removeEventListener("storage", onChange);
  };
}

const read = () =>
  readDictationAuto(typeof window === "undefined" ? null : window.localStorage);

/**
 * Whether dictation's auto mode is on for this device (D273), and a setter
 * that every open component hears. Off while rendering on the server.
 */
export function useDictationAuto(): [boolean, (on: boolean) => void] {
  const on = useSyncExternalStore(subscribe, read, () => false);
  const set = useCallback((next: boolean) => {
    try {
      if (next) window.localStorage.setItem(DICTATION_AUTO_KEY, "on");
      else window.localStorage.removeItem(DICTATION_AUTO_KEY);
      settingsChanged();
    } catch {
      // Storage blocked: the choice lasts until the page closes.
    }
    window.dispatchEvent(new Event(EVENT));
  }, []);
  return [on, set];
}
