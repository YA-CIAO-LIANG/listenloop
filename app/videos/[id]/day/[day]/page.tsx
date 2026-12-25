import type { Metadata } from "next";
import { oneLineTitle } from "@/lib/titles";
import { notFound, redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { DayGate } from "@/components/DayGate";
import { DaySession } from "@/components/DaySession";
import { VersionGate } from "@/components/VersionGate";
import { VideoAttribution } from "@/components/VideoAttribution";
import type { CycleDay, DayTask } from "@/lib/cycle";
import { getPracticeState } from "@/auth/practice-material";
import { PracticePreparing } from "@/components/PracticePreparing";
import {
  parseVersionParam,
  practiceRobots,
  preparingMetadata,
} from "@/lib/practice-material";

// Which task a day is depends on the practice's dictation plan (D260),
// read from progress in the browser: the page gives the title and intro of
// each task, and DaySession picks one. DayGate keeps days closed until
// they unlock.
function parseDay(day: string): CycleDay | null {
  return /^[1-7]$/.test(day) ? (Number(day) as CycleDay) : null;
}

/** Each task's title and intro on `day` (tasks the day can't be are unused). */
async function dayTexts(day: CycleDay) {
  const dictation = await getTranslations("dictation");
  const redictation = await getTranslations("redictation");
  const shadowing = await getTranslations("shadowing");
  const titles: Record<DayTask, string> = {
    dictation: day === 7 ? dictation("titleLast") : dictation("title"),
    redictation: redictation("title"),
    shadowing: shadowing("title", { day }),
  };
  // Shadowing's intro names the practice's own threshold (D293), which only
  // the browser knows: DaySession writes it.
  const intros: Record<Exclude<DayTask, "shadowing">, string> = {
    dictation: day === 7 ? dictation("introLast") : dictation("intro"),
    redictation: redictation("intro"),
  };
  return { titles, intros };
}

/**
 * The tab title. Days 2–6 are always shadowing; Day 1 and Day 7 depend on
 * the plan, which only the browser knows, so they say just the day.
 */
async function dayTitle(day: CycleDay) {
  if (day === 1 || day === 7) {
    return (await getTranslations("cycle"))("dayOnly", { day });
  }
  return (await getTranslations("shadowing"))("title", { day });
}

export async function generateMetadata({
  params,
  searchParams,
}: PageProps<"/videos/[id]/day/[day]">): Promise<Metadata> {
  const { id, day } = await params;
  const n = parseDay(day);
  const version = parseVersionParam((await searchParams).v);
  const state = n ? await getPracticeState(id, version) : null;
  if (state?.status === "preparing") return preparingMetadata(state);
  if (state?.status === "preview") return {};
  return state && n
    ? {
        title: `${await dayTitle(n)} · ${oneLineTitle({ en: state.material.title, zh: state.material.titleZh ?? null })}`,
        ...practiceRobots(state.material),
      }
    : {};
}

export default async function DayPage({
  params,
  searchParams,
}: PageProps<"/videos/[id]/day/[day]">) {
  const { id, day } = await params;
  const query = await searchParams;
  // ?retry=1 (from the video page) jumps straight into extra practice.
  const startInRetry = query.retry === "1";
  // ?v= keeps a week on the version it started with (D44, VersionGate).
  const version = parseVersionParam(query.v);
  const n = parseDay(day);
  const state = n ? await getPracticeState(id, version) : null;
  if (state?.status === "preparing") {
    return (
      <PracticePreparing
        practice={state}
        practiceHref={`/videos/${id}/day/${n}`}
      />
    );
  }
  // Not theirs to practice (D106): the preview, with what it'd take.
  if (state?.status === "preview") redirect(`/videos/${id}`);
  if (!state || !n) notFound();
  const video = state.material;
  const { titles, intros } = await dayTexts(n);

  return (
    <main className="min-h-svh w-full flex-1 px-4 py-6 split:px-6">
      <VersionGate videoId={video.id} version={video.version}>
        <DayGate
          videoId={video.id}
          videoTitle={oneLineTitle({
            en: video.title,
            zh: video.titleZh ?? null,
          })}
          day={n}
        >
          <DaySession
            video={video}
            day={n}
            titles={titles}
            intros={intros}
            startInRetry={startInRetry}
          >
            {video.attribution && (
              <VideoAttribution
                attribution={video.attribution}
                className="border-t border-line pt-6"
              />
            )}
          </DaySession>
        </DayGate>
      </VersionGate>
    </main>
  );
}
