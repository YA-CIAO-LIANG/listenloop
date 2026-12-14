import type { WritingProgress } from "./progress";

/**
 * Prompts whose writing progress the learner removed (D224), with when:
 * prompt id → ISO time. Progress merges by union across devices
 * (mergeWritingProgress), so without this a device that still has the
 * old progress would bring it back on its next sync. A progress saved
 * after the removal (the prompt started again) is kept.
 *
 * Stored as ll-writing-removed:v1 here and writing-removed in the account.
 */
export type RemovedProgress = Record<string, string>;

export const REMOVED_KEY = "ll-writing-removed:v1";

/** At most this many entries; the oldest go first. */
export const MAX_REMOVED = 500;

const isTime = (value: unknown): value is string =>
  typeof value === "string" && !Number.isNaN(Date.parse(value));

export function parseRemoved(value: unknown): RemovedProgress {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    return {};
  }
  const entries = Object.entries(value as Record<string, unknown>).filter(
    (entry): entry is [string, string] =>
      entry[0].length > 0 && entry[0].length <= 40 && isTime(entry[1]),
  );
  return Object.fromEntries(entries);
}

/** Both sides' removals, the later time for each prompt. */
export function mergeRemoved(
  a: RemovedProgress,
  b: RemovedProgress,
): RemovedProgress {
  const out: RemovedProgress = { ...a };
  for (const [id, at] of Object.entries(b)) {
    if (!out[id] || Date.parse(at) > Date.parse(out[id])) out[id] = at;
  }
  const entries = Object.entries(out);
  if (entries.length <= MAX_REMOVED) return out;
  return Object.fromEntries(
    entries
      .sort((x, y) => Date.parse(y[1]) - Date.parse(x[1]))
      .slice(0, MAX_REMOVED),
  );
}

/** Whether this progress was removed (and not saved again since). */
export function isRemoved(
  progress: Pick<WritingProgress, "promptId" | "updatedAt">,
  removed: RemovedProgress,
): boolean {
  const at = removed[progress.promptId];
  return !!at && Date.parse(progress.updatedAt) <= Date.parse(at);
}
