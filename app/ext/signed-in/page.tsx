import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("extension.signedIn");
  return { title: t("title"), robots: { index: false, follow: false } };
}

/** Where signing in from the side panel ends, in its own tab (D280). */
export default async function ExtensionSignedInPage() {
  const t = await getTranslations("extension.signedIn");
  return (
    <main className="mx-auto w-full max-w-content flex-1 space-y-4 px-4 py-12">
      <h1 className="font-display text-h1">{t("title")}</h1>
      <p className="text-ink-muted">{t("body")}</p>
    </main>
  );
}
