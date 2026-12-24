import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { ButtonLink } from "@/components/ButtonLink";
import { ExtensionSignIn } from "@/components/extension/ExtensionSignIn";
import { getSignedInUser } from "@/auth/session";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("extension.home");
  return { title: t("title"), robots: { index: false, follow: false } };
}

/**
 * The extension's side panel when its tab is neither a YouTube video nor
 * a selection (D280): what the extension does, and signing in.
 */
export default async function ExtensionHomePage() {
  const [t, user] = await Promise.all([
    getTranslations("extension.home"),
    getSignedInUser(),
  ]);
  return (
    <main className="mx-auto w-full max-w-content flex-1 space-y-8 px-4 py-8">
      <div className="space-y-4">
        <h1 className="font-display text-h1">{t("title")}</h1>
        <p className="text-ink-muted">{t("intro")}</p>
      </div>
      <ol className="list-decimal space-y-3 pl-6">
        <li>{t("steps.youtube")}</li>
        <li>{t("steps.text")}</li>
        <li>{t("steps.progress")}</li>
      </ol>
      {user ? (
        <div className="flex flex-wrap gap-3">
          <ButtonLink href="/practices" variant="primary" arrow>
            {t("progress")}
          </ButtonLink>
          <ButtonLink href="/materials" variant="secondary">
            {t("materials")}
          </ButtonLink>
        </div>
      ) : (
        <ExtensionSignIn />
      )}
    </main>
  );
}
