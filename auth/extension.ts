import { getAllVideos } from "@/lib/video-library";
import { customPracticeId } from "@/lib/practice-material";
import { oneLineTitle } from "@/lib/titles";
import { getServerSupabase } from "./server";
import type { SignedInUser } from "./session";

/** A practice of one YouTube video, for the extension's side panel. */
export type YouTubePracticeLink = {
  /** The practice's id in /videos/<id>. */
  id: string;
  title: string;
  official: boolean;
};

/** How many of the learner's own practices of one video are listed. */
const OWN_LIMIT = 5;

/**
 * Every practice of the YouTube video `youtubeId` the learner can open
 * (D280): the library's videos (a film cut into parts gives several), then
 * the learner's own practices made from its link, newest first.
 */
export async function practicesForYouTube(
  youtubeId: string,
  user: SignedInUser | null,
): Promise<YouTubePracticeLink[]> {
  const library = getAllVideos()
    .filter((video) => video.youtubeId === youtubeId)
    .map((video) => ({
      id: video.id,
      title: oneLineTitle({ en: video.title, zh: video.titleZh ?? null }),
      official: true,
    }));
  if (!user) return library;
  const supabase = await getServerSupabase();
  if (!supabase) return library;
  const { data } = await supabase
    .from("practices")
    .select("id, title, title_en, title_zh")
    .eq("user_id", user.id)
    .eq("youtube_id", youtubeId)
    .is("removed_at", null)
    .order("created_at", { ascending: false })
    .limit(OWN_LIMIT);
  const own = (data ?? []).map((row) => ({
    id: customPracticeId(row.id),
    title: oneLineTitle({
      en: row.title_en ?? row.title,
      zh: row.title_en ? row.title_zh : null,
    }),
    official: false,
  }));
  return [...library, ...own];
}
