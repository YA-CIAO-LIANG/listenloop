import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { MyPromptsList } from "@/components/writing/MyPromptsList";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("writingCustom");
  return { title: t("heading"), robots: { index: false } };
}

/** My prompts (D225): the learner's own writing prompts, apart from listening. */
export default async function MyPromptsPage() {
  const t = await getTranslations("writingCustom");
  return (
    <main className="mx-auto flex w-full max-w-content flex-1 flex-col gap-8 px-4 py-12 split:px-6">
      <header className="flex flex-col gap-4">
        <h1 className="font-display text-h1">{t("heading")}</h1>
        <p className="max-w-reading text-ink-muted">{t("mineIntro")}</p>
      </header>
      <MyPromptsList />
    </main>
  );
}
