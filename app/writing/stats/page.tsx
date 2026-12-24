import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { writingPrompts } from "@/data/writing";
import { ProgressGate } from "@/components/ProgressGate";
import { WritingStats } from "@/components/writing/WritingStats";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("writingStats");
  return { title: t("pageTitle"), robots: { index: false, follow: false } };
}

/**
 * WritingLoop's stats (D190): signed in only, like listening's /stats,
 * and apart from it (D214, D271): the header's "Stats" opens this page
 * in the writing area.
 */
export default async function WritingStatsPage() {
  const [t, locale] = await Promise.all([
    getTranslations("writingStats"),
    getLocale(),
  ]);
  const titles = Object.fromEntries(
    writingPrompts.map((p) => [
      p.id,
      locale === "en" ? p.title.en : p.title.zh,
    ]),
  );
  return (
    <main className="mx-auto w-full max-w-content flex-1 px-4 py-12 split:px-6">
      <h1 className="font-display text-h1">{t("pageTitle")}</h1>
      <p className="mt-4 max-w-reading text-ink-muted">{t("pageIntro")}</p>
      <ProgressGate place="practices" className="mt-8">
        <div className="mt-8">
          <WritingStats titles={titles} />
        </div>
      </ProgressGate>
    </main>
  );
}
