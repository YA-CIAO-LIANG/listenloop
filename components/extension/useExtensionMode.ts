"use client";

import { useSyncExternalStore } from "react";
import { extensionParentOrigin } from "./bridge";

const subscribe = () => () => {};

/**
 * Whether this page is in the extension's side panel (D280). False on the
 * server and in the first render, then the browser's answer: a framed
 * page never changes parents.
 */
export function useExtensionMode(): boolean {
  return useSyncExternalStore(
    subscribe,
    () => extensionParentOrigin() !== null,
    () => false,
  );
}
