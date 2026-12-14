import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { writingPrompts } from "@/data/writing";
import { WritingProgressList } from "@/components/writing/WritingProgressList";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("writingProgress");
  return { title: t("title"), robots: { index: false } };
}

/**
 * WritingLoop's progress (D224): every prompt started, apart from
 * listening's (/practices), each removable.
 */
export default async function WritingProgressPage() {
  const [t, locale] = await Promise.all([
    getTranslations("writingProgress"),
    getLocale(),
  ]);
  const titles = Object.fromEntries(
    writingPrompts.map((p) => [
      p.id,
      locale === "en" ? p.title.en : p.title.zh,
    ]),
  );
  return (
    <main className="mx-auto flex w-full max-w-content flex-1 flex-col gap-8 px-4 py-12 split:px-6">
      <header className="flex flex-col gap-4">
        <h1 className="font-display text-h1">{t("title")}</h1>
        <p className="max-w-reading text-ink-muted">{t("intro")}</p>
      </header>
      <WritingProgressList titles={titles} />
    </main>
  );
}
