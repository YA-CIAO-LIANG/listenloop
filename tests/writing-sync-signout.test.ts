import { describe, expect, it, vi } from "vitest";
import { clearPersonalData, personalDataClears } from "@/lib/personal-settings";
import { CUSTOM_KEY } from "@/lib/writing/custom";
import { REMOVED_KEY } from "@/lib/writing/removed";
import { DEFAULT_WRITING_SETTINGS } from "@/lib/writing/settings";
import {
  emptyNotebook,
  syncWriting,
  type WritingCloud,
} from "@/lib/writing/store";

function memoryStorage(): Storage {
  const map = new Map<string, string>();
  return {
    get length() {
      return map.size;
    },
    key: (i) => [...map.keys()][i] ?? null,
    getItem: (k) => map.get(k) ?? null,
    setItem: (k, v) => void map.set(k, String(v)),
    removeItem: (k) => void map.delete(k),
    clear: () => map.clear(),
  };
}

const diary = {
  id: "c-secretdiary1",
  kind: "diary" as const,
  title: "Secret diary",
  task: "",
  createdAt: "2026-10-31T10:00:00.000Z",
  updatedAt: "2026-10-31T10:00:00.000Z",
};

/** The account's copy, answering once `release` is called. */
function slowCloud() {
  let release = () => {};
  const gate = new Promise<void>((resolve) => (release = resolve));
  const later = <T>(value: T) => gate.then(() => value);
  const saves = vi.fn(async () => {});
  const cloud = {
    listProgress: () => later([]),
    getNotebook: () => later(emptyNotebook()),
    getSettings: () => later(DEFAULT_WRITING_SETTINGS),
    getCustom: () => later([diary]),
    getChats: () => later([]),
    getLog: () => later({ entries: {} }),
    // Removed progress (D224): the account's list comes down too.
    getRemoved: () => later({ "gept-letter-1": "2026-10-31T10:00:00.000Z" }),
    saveProgress: saves,
    saveRemoved: saves,
    removeProgress: saves,
    saveNotebook: saves,
    saveSettings: saves,
    saveCustom: saves,
    saveChats: saves,
    saveLog: saves,
  } as unknown as WritingCloud;
  return { cloud, release, saves };
}

describe("writing sync and signing out (D138)", () => {
  it("writes the account's writing here while still signed in", async () => {
    const storage = memoryStorage();
    const { cloud, release } = slowCloud();
    const sync = syncWriting(storage, cloud);
    release();
    await sync;
    expect(storage.getItem(CUSTOM_KEY)).toContain("Secret diary");
    expect(storage.getItem(REMOVED_KEY)).toContain("gept-letter-1");
  });

  it("writes nothing here when signed out while its requests were out", async () => {
    const storage = memoryStorage();
    const { cloud, release, saves } = slowCloud();
    const clears = personalDataClears();
    const sync = syncWriting(
      storage,
      cloud,
      () => personalDataClears() === clears,
    );
    clearPersonalData(storage);
    release();
    expect(await sync).toBe(false);
    expect(storage.getItem(CUSTOM_KEY)).toBeNull();
    expect(storage.getItem(REMOVED_KEY)).toBeNull();
    expect(saves).not.toHaveBeenCalled();
  });
});
