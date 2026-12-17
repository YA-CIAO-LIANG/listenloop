import type { Supabase } from "@/lib/supabase/browser";
import type { Json } from "@/lib/supabase/database.types";
import {
  emptyNotebook,
  mergeNotebooks,
  NOTEBOOK_KEY,
  parseNotebook,
  type Notebook,
} from "./notebook";
import {
  CHATS_KEY,
  mergeChats,
  parseChats,
  type ChatRecord,
} from "./chat/history";
import {
  CUSTOM_KEY,
  mergeCustomPrompts,
  parseCustomPrompts,
  type CustomPrompt,
} from "./custom";
import {
  LOG_KEY,
  mergeWritingLogs,
  parseWritingLog,
  type WritingLog,
} from "./log";
import {
  mergeWritingSettings,
  parseWritingSettings,
  SETTINGS_KEY,
  type WritingSettings,
} from "./settings";
import {
  isRemoved,
  mergeRemoved,
  parseRemoved,
  REMOVED_KEY,
  type RemovedProgress,
} from "./removed";
import {
  mergeWritingProgress,
  parseWritingProgress,
  WRITING_KEY_PREFIX,
  writingKey,
  type WritingProgress,
} from "./progress";

/**
 * Where WritingLoop keeps a learner's work (D187): this browser's
 * localStorage always, and the account's user_documents when signed in
 * (row level security: only the owner reads or writes them; admins'
 * pages never read them). No new table: documents are keyed
 * - `writing-<promptId>`: a prompt's progress (essays and feedback);
 * - `writing-notebook`: the notebook;
 * - `wdraft-<promptId>-<day>`: an unsent draft;
 * - `writing-settings`: the learner's settings (D194);
 * - `writing-custom`: the learner's own prompts (D196);
 * - `writing-chats`: past chats (D197);
 * - `writing-log`: the writing calendar's log (D201);
 * - `writing-removed`: prompts whose progress was removed (D224).
 * Prompt ids are at most 40 characters, so keys fit the column's 50.
 */
export const DRAFT_KEY_PREFIX = "ll-writing-draft:v1:";
export const draftKey = (promptId: string, day: number) =>
  `${DRAFT_KEY_PREFIX}${promptId}:${day}`;

const cloudProgressKey = (promptId: string) => `writing-${promptId}`;
const cloudDraftKey = (promptId: string, day: number) =>
  `wdraft-${promptId}-${day}`;
const CLOUD_NOTEBOOK = "writing-notebook";
const CLOUD_SETTINGS = "writing-settings";
const CLOUD_CUSTOM = "writing-custom";
const CLOUD_CHATS = "writing-chats";
const CLOUD_LOG = "writing-log";
const CLOUD_REMOVED = "writing-removed";
/** Documents under "writing-" that aren't a prompt's progress. */
const NOT_PROGRESS = new Set([
  CLOUD_NOTEBOOK,
  CLOUD_SETTINGS,
  CLOUD_CUSTOM,
  CLOUD_CHATS,
  CLOUD_LOG,
  CLOUD_REMOVED,
]);

/**
 * WritingLoop's single-document keys in this browser. Every one is the
 * account's: lib/personal-settings.ts clears them at sign-out (a test
 * checks each one here is cleared, so a new key can't be forgotten).
 */
export const WRITING_DOCUMENT_KEYS: readonly string[] = [
  NOTEBOOK_KEY,
  SETTINGS_KEY,
  CUSTOM_KEY,
  CHATS_KEY,
  LOG_KEY,
  REMOVED_KEY,
];

/** Every writing key in this browser, for clearing after sign-out (D138). */
export const isWritingStorageKey = (key: string) =>
  key.startsWith(WRITING_KEY_PREFIX) ||
  key.startsWith(DRAFT_KEY_PREFIX) ||
  WRITING_DOCUMENT_KEYS.includes(key);

function read(storage: Storage, key: string): unknown {
  try {
    const raw = storage.getItem(key);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function write(storage: Storage, key: string, value: unknown) {
  try {
    storage.setItem(key, JSON.stringify(value));
  } catch {
    // Storage full or blocked: kept for this page only.
  }
}

export function loadLocalProgress(
  storage: Storage,
  promptId: string,
): WritingProgress | null {
  const progress = parseWritingProgress(read(storage, writingKey(promptId)));
  return progress?.promptId === promptId ? progress : null;
}

export function saveLocalProgress(storage: Storage, progress: WritingProgress) {
  write(storage, writingKey(progress.promptId), progress);
}

export function listLocalProgress(storage: Storage): WritingProgress[] {
  const out: WritingProgress[] = [];
  try {
    for (let i = 0; i < storage.length; i++) {
      const key = storage.key(i);
      if (!key?.startsWith(WRITING_KEY_PREFIX)) continue;
      const progress = parseWritingProgress(read(storage, key));
      if (progress) out.push(progress);
    }
  } catch {
    // Blocked storage: nothing to list.
  }
  return out.sort((a, b) => (a.updatedAt < b.updatedAt ? 1 : -1));
}

export function removeLocalProgress(storage: Storage, promptId: string) {
  try {
    storage.removeItem(writingKey(promptId));
  } catch {
    // Nothing to remove.
  }
}

export function loadLocalRemoved(storage: Storage): RemovedProgress {
  return parseRemoved(read(storage, REMOVED_KEY));
}

export function saveLocalRemoved(storage: Storage, removed: RemovedProgress) {
  write(storage, REMOVED_KEY, removed);
}

export function loadLocalNotebook(storage: Storage): Notebook {
  return parseNotebook(read(storage, NOTEBOOK_KEY));
}

export function saveLocalNotebook(storage: Storage, notebook: Notebook) {
  write(storage, NOTEBOOK_KEY, notebook);
}

export function loadLocalSettings(storage: Storage): WritingSettings {
  return parseWritingSettings(read(storage, SETTINGS_KEY));
}

export function saveLocalSettings(storage: Storage, settings: WritingSettings) {
  write(storage, SETTINGS_KEY, settings);
}

export function loadLocalCustom(storage: Storage): CustomPrompt[] {
  return parseCustomPrompts(read(storage, CUSTOM_KEY));
}

export function saveLocalCustom(storage: Storage, prompts: CustomPrompt[]) {
  write(storage, CUSTOM_KEY, { prompts });
}

export function loadLocalChats(storage: Storage): ChatRecord[] {
  return parseChats(read(storage, CHATS_KEY));
}

export function saveLocalChats(storage: Storage, chats: ChatRecord[]) {
  write(storage, CHATS_KEY, { chats });
}

export function loadLocalLog(storage: Storage): WritingLog {
  return parseWritingLog(read(storage, LOG_KEY));
}

export function saveLocalLog(storage: Storage, log: WritingLog) {
  write(storage, LOG_KEY, log);
}

export type Draft = { text: string; at: string };

export function loadLocalDraft(
  storage: Storage,
  promptId: string,
  day: number,
): Draft | null {
  const value = read(storage, draftKey(promptId, day)) as Draft | null;
  return value && typeof value.text === "string" ? value : null;
}

export function saveLocalDraft(
  storage: Storage,
  promptId: string,
  day: number,
  draft: Draft | null,
) {
  if (draft === null) {
    try {
      storage.removeItem(draftKey(promptId, day));
    } catch {
      // Nothing to remove.
    }
    return;
  }
  write(storage, draftKey(promptId, day), draft);
}

/** The account's copy, through the browser's Supabase client (RLS). */
export function writingCloud(client: () => Promise<Supabase>, userId: string) {
  const fail = (error: { message: string } | null) => {
    if (error) throw new Error(`Writing sync failed: ${error.message}`);
  };
  const put = async (key: string, data: unknown) => {
    const { error } = await (
      await client()
    )
      .from("user_documents")
      .upsert({ user_id: userId, key, data: data as Json });
    fail(error);
  };
  const get = async (key: string) => {
    const { data, error } = await (
      await client()
    )
      .from("user_documents")
      .select("data")
      .eq("user_id", userId)
      .eq("key", key)
      .maybeSingle();
    fail(error);
    return data?.data ?? null;
  };
  return {
    async listProgress(): Promise<WritingProgress[]> {
      const { data, error } = await (
        await client()
      )
        .from("user_documents")
        .select("key, data")
        .eq("user_id", userId)
        .like("key", "writing-%");
      fail(error);
      return (data ?? [])
        .filter((row) => !NOT_PROGRESS.has(row.key))
        .map((row) => parseWritingProgress(row.data))
        .filter((p): p is WritingProgress => p !== null);
    },
    saveProgress: (progress: WritingProgress) =>
      put(cloudProgressKey(progress.promptId), progress),
    async removeProgress(promptId: string) {
      const { error } = await (
        await client()
      )
        .from("user_documents")
        .delete()
        .eq("user_id", userId)
        .eq("key", cloudProgressKey(promptId));
      fail(error);
    },
    async getRemoved(): Promise<RemovedProgress> {
      return parseRemoved(await get(CLOUD_REMOVED));
    },
    saveRemoved: (removed: RemovedProgress) => put(CLOUD_REMOVED, removed),
    async getNotebook(): Promise<Notebook> {
      return parseNotebook(await get(CLOUD_NOTEBOOK));
    },
    saveNotebook: (notebook: Notebook) => put(CLOUD_NOTEBOOK, notebook),
    async getSettings(): Promise<WritingSettings> {
      return parseWritingSettings(await get(CLOUD_SETTINGS));
    },
    saveSettings: (settings: WritingSettings) => put(CLOUD_SETTINGS, settings),
    async getCustom(): Promise<CustomPrompt[]> {
      return parseCustomPrompts(await get(CLOUD_CUSTOM));
    },
    saveCustom: (prompts: CustomPrompt[]) => put(CLOUD_CUSTOM, { prompts }),
    async getChats(): Promise<ChatRecord[]> {
      return parseChats(await get(CLOUD_CHATS));
    },
    saveChats: (chats: ChatRecord[]) => put(CLOUD_CHATS, { chats }),
    async getLog(): Promise<WritingLog> {
      return parseWritingLog(await get(CLOUD_LOG));
    },
    saveLog: (log: WritingLog) => put(CLOUD_LOG, log),
    async getDraft(promptId: string, day: number): Promise<Draft | null> {
      const value = (await get(cloudDraftKey(promptId, day))) as Draft | null;
      return value && typeof value.text === "string" ? value : null;
    },
    saveDraft: (promptId: string, day: number, draft: Draft) =>
      put(cloudDraftKey(promptId, day), draft),
    async removeDraft(promptId: string, day: number) {
      const { error } = await (
        await client()
      )
        .from("user_documents")
        .delete()
        .eq("user_id", userId)
        .eq("key", cloudDraftKey(promptId, day));
      fail(error);
    },
  };
}

export type WritingCloud = ReturnType<typeof writingCloud>;

/**
 * Brings this browser and the account together: each prompt merged
 * (mergeWritingProgress), the notebook entry by entry; both sides get the
 * result. Returns whether anything here changed.
 */
export async function syncWriting(
  storage: Storage,
  cloud: WritingCloud,
  /** False once this device's data was cleared (sign-out): write nothing. */
  stillCurrent: () => boolean = () => true,
): Promise<boolean> {
  const [
    remoteAll,
    remoteNotebook,
    remoteSettings,
    remoteCustom,
    remoteChats,
    remoteLog,
    remoteRemoved,
  ] = await Promise.all([
    cloud.listProgress(),
    cloud.getNotebook(),
    cloud.getSettings(),
    cloud.getCustom(),
    cloud.getChats(),
    cloud.getLog(),
    cloud.getRemoved(),
  ]);
  // Signed out while the requests were out: this browser is no longer
  // the account's, so its data must not come back here (D138).
  if (!stillCurrent()) return false;
  let changed = false;
  const uploads: Promise<void>[] = [];
  // Removed progress (D224) stays removed on every device.
  const localRemoved = loadLocalRemoved(storage);
  const removed = mergeRemoved(localRemoved, remoteRemoved);
  if (JSON.stringify(removed) !== JSON.stringify(localRemoved)) {
    saveLocalRemoved(storage, removed);
  }
  if (JSON.stringify(removed) !== JSON.stringify(remoteRemoved)) {
    uploads.push(cloud.saveRemoved(removed));
  }
  const local = listLocalProgress(storage).filter((p) => {
    if (!isRemoved(p, removed)) return true;
    removeLocalProgress(storage, p.promptId);
    changed = true;
    return false;
  });
  const remote = remoteAll.filter((p) => {
    if (!isRemoved(p, removed)) return true;
    uploads.push(cloud.removeProgress(p.promptId));
    return false;
  });
  const ids = new Set([...local, ...remote].map((p) => p.promptId));
  for (const id of ids) {
    const mine = local.find((p) => p.promptId === id);
    const theirs = remote.find((p) => p.promptId === id);
    const merged =
      mine && theirs ? mergeWritingProgress(mine, theirs) : (mine ?? theirs)!;
    if (JSON.stringify(merged) !== JSON.stringify(mine)) {
      saveLocalProgress(storage, merged);
      changed = true;
    }
    if (JSON.stringify(merged) !== JSON.stringify(theirs)) {
      uploads.push(cloud.saveProgress(merged));
    }
  }
  const localNotebook = loadLocalNotebook(storage);
  const notebook = mergeNotebooks(localNotebook, remoteNotebook);
  if (JSON.stringify(notebook) !== JSON.stringify(localNotebook)) {
    saveLocalNotebook(storage, notebook);
    changed = true;
  }
  if (JSON.stringify(notebook) !== JSON.stringify(remoteNotebook)) {
    uploads.push(cloud.saveNotebook(notebook));
  }
  const localSettings = loadLocalSettings(storage);
  const settings = mergeWritingSettings(localSettings, remoteSettings);
  if (JSON.stringify(settings) !== JSON.stringify(localSettings)) {
    saveLocalSettings(storage, settings);
    changed = true;
  }
  if (JSON.stringify(settings) !== JSON.stringify(remoteSettings)) {
    uploads.push(cloud.saveSettings(settings));
  }
  const localCustom = loadLocalCustom(storage);
  const custom = mergeCustomPrompts(localCustom, remoteCustom);
  if (JSON.stringify(custom) !== JSON.stringify(localCustom)) {
    saveLocalCustom(storage, custom);
    changed = true;
  }
  if (JSON.stringify(custom) !== JSON.stringify(remoteCustom)) {
    uploads.push(cloud.saveCustom(custom));
  }
  const localChats = loadLocalChats(storage);
  const chats = mergeChats(localChats, remoteChats);
  if (JSON.stringify(chats) !== JSON.stringify(localChats)) {
    saveLocalChats(storage, chats);
    changed = true;
  }
  if (JSON.stringify(chats) !== JSON.stringify(remoteChats)) {
    uploads.push(cloud.saveChats(chats));
  }
  const localLog = loadLocalLog(storage);
  const log = mergeWritingLogs(localLog, remoteLog);
  if (JSON.stringify(log) !== JSON.stringify(localLog)) {
    saveLocalLog(storage, log);
    changed = true;
  }
  if (JSON.stringify(log) !== JSON.stringify(remoteLog)) {
    uploads.push(cloud.saveLog(log));
  }
  await Promise.all(uploads);
  return changed;
}

export { emptyNotebook };
