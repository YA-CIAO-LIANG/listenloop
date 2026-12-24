import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { ExtensionSignIn } from "@/components/extension/ExtensionSignIn";
import { getSignedInUser } from "@/auth/session";
import { extensionCreatePath } from "@/lib/extension";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("extension.text");
  return { title: t("title"), robots: { index: false, follow: false } };
}

/**
 * The side panel after "Practice the selected text" (D280): the create
 * form, which asks the panel for the selection; signing in first.
 */
export default async function ExtensionTextPage() {
  if (await getSignedInUser()) redirect(extensionCreatePath({ text: true }));
  const t = await getTranslations("extension.text");
  return (
    <main className="mx-auto w-full max-w-content flex-1 space-y-8 px-4 py-8">
      <div className="space-y-4">
        <h1 className="font-display text-h1">{t("title")}</h1>
        <p className="text-ink-muted">{t("signedOut")}</p>
      </div>
      <ExtensionSignIn />
    </main>
  );
}
