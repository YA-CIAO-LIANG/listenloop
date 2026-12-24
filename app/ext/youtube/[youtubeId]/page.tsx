import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { ButtonLink } from "@/components/ButtonLink";
import { CardLink } from "@/components/CardLink";
import { ExtensionSignIn } from "@/components/extension/ExtensionSignIn";
import { TabTranscript } from "@/components/extension/TabTranscript";
import { WatchTranscript } from "@/components/extension/WatchTranscript";
import { practicesForYouTube } from "@/auth/extension";
import { getPracticeState } from "@/auth/practice-material";
import { getSignedInUser } from "@/auth/session";
import { extensionCreatePath } from "@/lib/extension";
import { practiceLines } from "@/lib/extension-watch";
import { youtubeEnabled } from "@/auth/youtube";
import { YOUTUBE_LINK_PRACTICES_ENABLED } from "@/lib/features";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("extension.youtube");
  return { title: t("title"), robots: { index: false, follow: false } };
}

/**
 * The side panel on a YouTube video (D280, D281): the video's bilingual
 * transcript, following the tab, with the way into its practice. With no
 * practice yet, the English lines YouTube shows, and "Show Chinese",
 * which makes one (AI translation, once, within the plan).
 */
export default async function ExtensionYouTubePage({
  params,
}: PageProps<"/ext/youtube/[youtubeId]">) {
  const { youtubeId } = await params;
  if (!/^[\w-]{11}$/.test(youtubeId)) notFound();
  const user = await getSignedInUser();
  const practices = await practicesForYouTube(youtubeId, user);
  const t = await getTranslations("extension.youtube");
  // Making one needs the YouTube lookup (D97, D129): without it, say so
  // rather than open a form that has no YouTube option.
  const canMake = YOUTUBE_LINK_PRACTICES_ENABLED && youtubeEnabled();

  if (practices.length > 0) {
    const states = await Promise.all(
      practices.map((practice) => getPracticeState(practice.id)),
    );
    const materials = states.flatMap((state) =>
      state?.status === "ready" ? [state.material] : [],
    );
    const lines = practiceLines(materials);
    const [first] = practices;
    return (
      <main className="mx-auto w-full max-w-content flex-1 space-y-8 px-4 py-6">
        <div className="space-y-4">
          <h1 className="font-display text-h2">
            {practices.length === 1 ? first.title : t("title")}
          </h1>
          {practices.length === 1 ? (
            <ButtonLink href={`/videos/${first.id}`} variant="primary" arrow>
              {t("practice")}
            </ButtonLink>
          ) : (
            <>
              <p className="text-ink-muted">{t("several")}</p>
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
            </>
          )}
        </div>
        {lines.length > 0 && (
          <WatchTranscript
            youtubeId={youtubeId}
            lines={lines}
            // Watching counts toward the practice it comes from (D74).
            timeKey={first.id}
          />
        )}
      </main>
    );
  }

  return (
    <main className="mx-auto w-full max-w-content flex-1 space-y-8 px-4 py-6">
      <div className="space-y-4">
        <h1 className="font-display text-h2">{t("title")}</h1>
        <p className="text-ink-muted">
          {canMake ? t("none") : t("noneUnavailable")}
        </p>
        {!user ? (
          <ExtensionSignIn />
        ) : (
          canMake && (
            <div className="space-y-2">
              <ButtonLink
                href={extensionCreatePath({ youtubeId })}
                variant="primary"
                arrow
              >
                {t("showZh")}
              </ButtonLink>
              <p className="text-supporting text-ink-muted">
                {t("showZhNote")}
              </p>
            </div>
          )
        )}
      </div>
      <TabTranscript youtubeId={youtubeId} />
    </main>
  );
}
