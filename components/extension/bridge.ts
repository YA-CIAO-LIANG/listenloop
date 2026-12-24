"use client";

import {
  extensionParentOrigin,
  frameMessage,
  isExtensionOrigin,
  parsePanelMessage,
  type FrameMessage,
  type PanelMessage,
} from "@/lib/extension";

/** The page's side of the extension's side panel (D280). */
export { extensionParentOrigin };

/** Sends a message to the side panel; false outside the extension. */
export function sendToPanel(message: FrameMessage): boolean {
  const origin = extensionParentOrigin();
  if (!origin) return false;
  window.parent.postMessage(frameMessage(message), origin);
  return true;
}

/** Calls `listener` for every message from the side panel. */
export function onPanelMessage(
  listener: (message: PanelMessage) => void,
): () => void {
  const handle = (event: MessageEvent) => {
    if (event.source !== window.parent || !isExtensionOrigin(event.origin)) {
      return;
    }
    const message = parsePanelMessage(event.data);
    if (message) listener(message);
  };
  window.addEventListener("message", handle);
  return () => window.removeEventListener("message", handle);
}

/**
 * Asks the side panel once and waits for the first answer `pick` accepts;
 * null after `timeoutMs` (or outside the extension).
 */
export function askPanel<T>(
  message: FrameMessage,
  pick: (answer: PanelMessage) => T | undefined,
  timeoutMs = 15_000,
): Promise<T | null> {
  return new Promise((resolve) => {
    let done = false;
    const finish = (value: T | null) => {
      if (done) return;
      done = true;
      stop();
      window.clearTimeout(timer);
      resolve(value);
    };
    const stop = onPanelMessage((answer) => {
      const value = pick(answer);
      if (value !== undefined) finish(value);
    });
    const timer = window.setTimeout(() => finish(null), timeoutMs);
    if (!sendToPanel(message)) finish(null);
  });
}
