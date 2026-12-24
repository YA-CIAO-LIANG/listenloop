import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { ButtonLink } from "@/components/ButtonLink";
import { CardLink } from "@/components/CardLink";
import { ExtensionSignIn } from "@/components/extension/ExtensionSignIn";
import { practicesForYouTube } from "@/auth/extension";
import { getSignedInUser } from "@/auth/session";
import { extensionCreatePath } from "@/lib/extension";
import { youtubeEnabled } from "@/auth/youtube";
import { YOUTUBE_LINK_PRACTICES_ENABLED } from "@/lib/features";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("extension.youtube");
  return { title: t("title"), robots: { index: false, follow: false } };
}

/**
 * The side panel on a YouTube video (D280): its practice when there's
 * exactly one (the library's, or the learner's own), a choice when there
 * are several, and making one from the video when there's none.
 */
export default async function ExtensionYouTubePage({
  params,
}: PageProps<"/ext/youtube/[youtubeId]">) {
  const { youtubeId } = await params;
  if (!/^[\w-]{11}$/.test(youtubeId)) notFound();
  const user = await getSignedInUser();
  const practices = await practicesForYouTube(youtubeId, user);
  if (practices.length === 1) redirect(`/videos/${practices[0].id}`);
  const t = await getTranslations("extension.youtube");
  // Making one needs the YouTube lookup (D97, D129): without it, say so
  // rather than open a form that has no YouTube option.
  const canMake = YOUTUBE_LINK_PRACTICES_ENABLED && youtubeEnabled();
  if (practices.length === 0 && user && canMake) {
    redirect(extensionCreatePath({ youtubeId }));
  }
  return (
    <main className="mx-auto w-full max-w-content flex-1 space-y-8 px-4 py-8">
      <div className="space-y-4">
        <h1 className="font-display text-h1">{t("title")}</h1>
        <p className="text-ink-muted">
          {practices.length > 0
            ? t("several")
            : canMake
              ? t("none")
              : t("noneUnavailable")}
        </p>
      </div>
      {practices.length > 0 && (
        <ul className="space-y-3">
          {practices.map((practice) => (
            <li key={practice.id}>
              <CardLink href={`/videos/${practice.id}`}>
                <span className="font-medium">{practice.title}</span>
                <span className="mt-1 block text-supporting text-ink-muted">
                  {practice.official ? t("official") : t("own")}
                </span>
              </CardLink>
            </li>
          ))}
        </ul>
      )}
      {!user ? (
        <ExtensionSignIn />
      ) : (
        canMake && (
          <ButtonLink href={extensionCreatePath({ youtubeId })} arrow>
            {t("create")}
          </ButtonLink>
        )
      )}
    </main>
  );
}
