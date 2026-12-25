"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { useExtensionMode } from "./useExtensionMode";

/**
 * The extension is for listening only (D302): a writing page opened in
 * the side panel goes to the listening home instead.
 */
export function ExtensionListeningOnly() {
  const inExtension = useExtensionMode();
  const router = useRouter();
  useEffect(() => {
    if (inExtension) router.replace("/");
  }, [inExtension, router]);
  return null;
}
