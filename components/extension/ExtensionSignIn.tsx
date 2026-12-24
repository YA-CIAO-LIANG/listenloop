"use client";

import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useEffect } from "react";
import { Button } from "@/components/Button";
import { sendToPanel } from "./bridge";

/** Where signing in from the side panel ends (a tab the learner closes). */
export const SIGNED_IN_PATH = "/ext/signed-in";

/**
 * Signing in from the extension's side panel (D280). Google's sign-in
 * page can't be shown in a frame, so it opens in a new tab; when the
 * learner comes back to the panel, the page reloads signed in (the panel
 * and the tab share the site's cookies).
 */
export function ExtensionSignIn() {
  const t = useTranslations("extension.signIn");
  const router = useRouter();

  useEffect(() => {
    const refresh = () => router.refresh();
    window.addEventListener("focus", refresh);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      window.removeEventListener("focus", refresh);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [router]);

  function signIn() {
    const path = `/login?next=${encodeURIComponent(SIGNED_IN_PATH)}`;
    if (!sendToPanel({ type: "open", path })) {
      window.open(path, "_blank", "noopener");
    }
  }

  return (
    <section className="space-y-4 rounded-base border border-line surface-card p-6">
      <h2 className="font-display text-h2">{t("title")}</h2>
      <p className="text-ink-muted">{t("body")}</p>
      <Button variant="primary" arrow onClick={signIn}>
        {t("button")}
      </Button>
      <p className="text-supporting text-ink-muted">{t("after")}</p>
    </section>
  );
}
