/**
 * Hands-free practice (D125): after one tap on "Start practice", sentences
 * play by themselves; shadowing listens after each one, moves on when it
 * passes, and plays again when it doesn't. On by default; a per-device
 * choice, since it depends on the device's speakers and microphone.
 */
export const HANDS_FREE_KEY = "ll-hands-free:v1";

/** Waits after a shadowing result before moving on or trying again. */
export const HANDS_FREE_NEXT_MS = 1200;
export const HANDS_FREE_RETRY_MS = 1800;

/** Stored as "off" when turned off; anything else (or nothing) is on. */
export function readHandsFree(
  storage: Pick<Storage, "getItem"> | null,
): boolean {
  try {
    return storage?.getItem(HANDS_FREE_KEY) !== "off";
  } catch {
    return true;
  }
}

/**
 * Dictation's own auto mode (D271): off by default (manual). When on, one
 * tap on "Start practice", then after each answer the result shows for a
 * while and the next sentence plays by itself. Longer than shadowing's
 * pause, so the word-by-word comparison can be read.
 */
export const DICTATION_AUTO_KEY = "ll-dictation-auto:v1";
export const DICTATION_AUTO_NEXT_MS = 2500;

/** Stored as "on" when turned on; anything else (or nothing) is off. */
export function readDictationAuto(
  storage: Pick<Storage, "getItem"> | null,
): boolean {
  try {
    return storage?.getItem(DICTATION_AUTO_KEY) === "on";
  } catch {
    return false;
  }
}
