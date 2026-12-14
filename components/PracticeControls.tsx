"use client";

import { useTranslations } from "next-intl";
import { useId, useState } from "react";
import {
  deletePractice as deletePracticeAction,
  movePractice as movePracticeAction,
} from "@/app/materials/organize-actions";
import type { Visibility } from "@/lib/custom-practice/organize";
import { customPracticeId } from "@/lib/practice-material";
import type { ProgressStore } from "@/lib/storage/progress-store";
import { Button } from "./Button";
import { useStores } from "./StoresProvider";
import { useOrganizeAction } from "./useOrganizeAction";
import { VisibilityToggle } from "./VisibilityToggle";

type PracticeControlsProps = {
  practice: {
    id: string;
    title: string;
    /** Taken down by an admin (D31): it can't be made public again. */
    removed?: boolean;
    /** Official (D46): always public, so there's no private switch. */
    official?: boolean;
    /**
     * A YouTube video under the standard license (D97): the uploader
     * didn't allow reuse, so it stays private.
     */
    privateOnly?: boolean;
    /** From the author's own recording (D130): public needs the rights. */
    needsRights?: boolean;
    collectionId: string | null;
    visibility: Visibility;
  };
  collections: { id: string; title: string }[];
  /** The folder is chosen elsewhere ("Move to" in My materials, D147). */
  hideCollection?: boolean;
  /** Injected in tests; the Server Actions otherwise. */
  movePractice?: typeof movePracticeAction;
  deletePractice?: typeof deletePracticeAction;
  /** Injected in tests; defaults to the page's stores. */
  progressStore?: ProgressStore;
};

/**
 * A created practice's collection, public or private, and deleting it
 * (D223): either only its 7-day progress (the material stays in My
 * materials, to start again) or the material and the progress together,
 * so nothing is left behind in My progress.
 */
export function PracticeControls({
  practice,
  collections,
  hideCollection = false,
  movePractice = movePracticeAction,
  deletePractice = deletePracticeAction,
  progressStore,
}: PracticeControlsProps) {
  const t = useTranslations("organize");
  const stores = useStores();
  const progress = progressStore ?? stores.progress;
  const videoId = customPracticeId(practice.id);
  const selectId = useId();
  const [confirming, setConfirming] = useState(false);
  const [progressNotice, setProgressNotice] = useState<
    "removed" | "failed" | null
  >(null);
  const move = useOrganizeAction();
  const remove = useOrganizeAction();

  async function removeProgress() {
    try {
      await progress.remove(videoId);
      setProgressNotice("removed");
      setConfirming(false);
    } catch {
      setProgressNotice("failed");
    }
  }

  async function removeAll() {
    const deleted = await remove.run(() => deletePractice(practice.id));
    // The material is gone: its progress would only be an orphan now.
    if (deleted) await progress.remove(videoId).catch(() => undefined);
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
        <div className={hideCollection ? "hidden" : "flex items-center gap-2"}>
          <label htmlFor={selectId} className="text-supporting text-ink-muted">
            {t("collectionLabel")}
          </label>
          <select
            id={selectId}
            value={practice.collectionId ?? ""}
            disabled={move.pending}
            onChange={(event) =>
              move.run(() =>
                movePractice(practice.id, event.target.value || null),
              )
            }
            className="h-8 rounded-base border border-line bg-surface px-2 text-supporting focus-visible:border-accent pointer-coarse:min-h-11"
          >
            <option value="">{t("ungrouped")}</option>
            {collections.map((collection) => (
              <option key={collection.id} value={collection.id}>
                {collection.title}
              </option>
            ))}
          </select>
        </div>
        {practice.official ? (
          <p className="text-supporting text-ink-muted">
            {t("officialPublic")}
          </p>
        ) : practice.privateOnly ? (
          <p className="text-supporting text-ink-muted">
            {t("youtubePrivateOnly")}
          </p>
        ) : (
          !practice.removed && (
            <VisibilityToggle
              kind="practice"
              id={practice.id}
              name={practice.title}
              visibility={practice.visibility}
              needsRights={practice.needsRights}
            />
          )
        )}
        {!confirming && (
          <Button
            variant="ghost"
            size="sm"
            onClick={() => {
              setConfirming(true);
              setProgressNotice(null);
            }}
          >
            {t("deletePractice")}
          </Button>
        )}
      </div>
      {progressNotice && (
        <p
          role="status"
          className={`text-supporting ${progressNotice === "failed" ? "text-error" : "text-ink-muted"}`}
        >
          {t(
            progressNotice === "removed"
              ? "progressRemoved"
              : "progressRemoveFailed",
          )}
        </p>
      )}
      {move.error && (
        <p role="alert" className="text-supporting text-error">
          {t(`errors.${move.error}`)}
        </p>
      )}
      {confirming && (
        <div className="space-y-3 rounded-base border border-error p-4">
          <p className="text-supporting">
            {t("deletePracticeConfirm", { title: practice.title })}
          </p>
          <ul className="list-disc space-y-1 pl-5 text-supporting text-ink-muted">
            <li>{t("deleteProgressOnlyHelp")}</li>
            <li>{t("deleteAllHelp")}</li>
          </ul>
          <div className="flex flex-wrap gap-3">
            <Button
              variant="secondary"
              size="sm"
              disabled={remove.pending}
              onClick={removeProgress}
            >
              {t("deleteProgressOnly")}
            </Button>
            <Button
              variant="danger"
              size="sm"
              disabled={remove.pending}
              onClick={removeAll}
            >
              {remove.pending ? t("deleting") : t("deletePracticeButton")}
            </Button>
            <Button
              variant="ghost"
              size="sm"
              disabled={remove.pending}
              onClick={() => {
                setConfirming(false);
                remove.clearError();
              }}
            >
              {t("cancel")}
            </Button>
          </div>
          {remove.error && (
            <p role="alert" className="text-supporting text-error">
              {t(`errors.${remove.error}`)}
            </p>
          )}
        </div>
      )}
    </div>
  );
}
