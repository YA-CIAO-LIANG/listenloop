import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { ButtonLink } from "@/components/ButtonLink";
import { CardLink } from "@/components/CardLink";
import { practicesForYouTube } from "@/auth/extension";
import { canCreatePractices } from "@/auth/creator";
import { getSignedInUser } from "@/auth/session";
import { youtubeEnabled } from "@/auth/youtube";
import { YOUTUBE_LINK_PRACTICES_ENABLED } from "@/lib/features";
import { shareCreatePath, sharedYouTubeId, shareField } from "@/lib/share";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("share");
  return { title: t("title"), robots: { index: false, follow: false } };
}

/**
 * What a share from the phone opens (D282): a YouTube video's practice
 * when there's one (the library's or the learner's own), a choice among
 * several, or making one from the video; otherwise why nothing opened.
 */
export default async function SharePage({ searchParams }: PageProps<"/share">) {
  const query = await searchParams;
  // ?v=<id>: back from signing in (the share's own fields are gone then).
  const back = shareField(query.v);
  const youtubeId =
    (back && /^[\w-]{11}$/.test(back) ? back : null) ??
    sharedYouTubeId({
      url: shareField(query.url),
      text: shareField(query.text),
      title: shareField(query.title),
    });
  const t = await getTranslations("share");
  if (!youtubeId) {
    return (
      <main className="mx-auto w-full max-w-content flex-1 space-y-6 px-4 py-8">
        <h1 className="font-display text-h1">{t("title")}</h1>
        <p className="text-ink-muted">{t("notYouTube")}</p>
        <ButtonLink href="/" variant="secondary" arrow>
          {t("home")}
        </ButtonLink>
      </main>
    );
  }
  const user = await getSignedInUser();
  const practices = await practicesForYouTube(youtubeId, user);
  if (practices.length === 1) redirect(`/videos/${practices[0].id}`);
  const canMake =
    YOUTUBE_LINK_PRACTICES_ENABLED &&
    youtubeEnabled() &&
    canCreatePractices(user);
  if (practices.length === 0 && canMake) redirect(shareCreatePath(youtubeId));
  return (
    <main className="mx-auto w-full max-w-content flex-1 space-y-6 px-4 py-8">
      <h1 className="font-display text-h1">{t("title")}</h1>
      {practices.length > 0 ? (
        <>
          <p className="text-ink-muted">{t("several")}</p>
          <ul className="space-y-3">
            {practices.map((practice) => (
              <li key={practice.id}>
                <CardLink href={`/videos/${practice.id}`}>
                  <span className="font-medium">{practice.title}</span>
                </CardLink>
              </li>
            ))}
          </ul>
        </>
      ) : (
        <>
          <p className="text-ink-muted">
            {user ? t("noneCannotCreate") : t("noneSignedOut")}
          </p>
          <ButtonLink
            href={
              user
                ? "/pricing?from=youtube"
                : `/login?next=${encodeURIComponent(`/share?v=${youtubeId}`)}`
            }
            variant="primary"
            arrow
          >
            {user ? t("seePlans") : t("signIn")}
          </ButtonLink>
        </>
      )}
    </main>
  );
}
