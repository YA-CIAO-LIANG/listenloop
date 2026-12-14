import { beforeEach, describe, expect, it, vi } from "vitest";
import { emptyNotebook } from "@/lib/writing/notebook";
import { newWritingProgress } from "@/lib/writing/progress";
import {
  isRemoved,
  MAX_REMOVED,
  mergeRemoved,
  parseRemoved,
  REMOVED_KEY,
} from "@/lib/writing/removed";
import {
  listLocalProgress,
  loadLocalRemoved,
  saveLocalProgress,
  saveLocalRemoved,
  syncWriting,
  type WritingCloud,
} from "@/lib/writing/store";

class MemoryStorage implements Storage {
  private items = new Map<string, string>();
  get length() {
    return this.items.size;
  }
  clear() {
    this.items.clear();
  }
  getItem(key: string) {
    return this.items.get(key) ?? null;
  }
  key(index: number) {
    return [...this.items.keys()][index] ?? null;
  }
  removeItem(key: string) {
    this.items.delete(key);
  }
  setItem(key: string, value: string) {
    this.items.set(key, value);
  }
}

const at = (iso: string) => new Date(iso);
const progress = (id: string, time: string) =>
  newWritingProgress(id, "2026-12-01", at(time));

describe("removed writing progress (D224)", () => {
  it("keeps only valid entries", () => {
    expect(
      parseRemoved({
        "opinion-gap-year": "2026-12-10T00:00:00.000Z",
        bad: "not a date",
        "": "2026-12-10T00:00:00.000Z",
      }),
    ).toEqual({ "opinion-gap-year": "2026-12-10T00:00:00.000Z" });
    expect(parseRemoved(null)).toEqual({});
    expect(parseRemoved(["x"])).toEqual({});
  });

  it("merges by the later removal", () => {
    expect(
      mergeRemoved(
        { a: "2026-12-01T00:00:00.000Z", b: "2026-12-05T00:00:00.000Z" },
        { a: "2026-12-03T00:00:00.000Z", c: "2026-12-02T00:00:00.000Z" },
      ),
    ).toEqual({
      a: "2026-12-03T00:00:00.000Z",
      b: "2026-12-05T00:00:00.000Z",
      c: "2026-12-02T00:00:00.000Z",
    });
  });

  it("drops the oldest past the cap", () => {
    const many = Object.fromEntries(
      Array.from({ length: MAX_REMOVED + 1 }, (_, i) => [
        `p${i}`,
        new Date(Date.UTC(2026, 0, 1) + i * 60_000).toISOString(),
      ]),
    );
    const merged = mergeRemoved(many, {});
    expect(Object.keys(merged)).toHaveLength(MAX_REMOVED);
    expect(merged.p0).toBeUndefined();
  });

  it("keeps progress saved after the removal (started again)", () => {
    const removed = { a: "2026-12-05T00:00:00.000Z" };
    expect(isRemoved(progress("a", "2026-12-04T00:00:00.000Z"), removed)).toBe(
      true,
    );
    expect(isRemoved(progress("a", "2026-12-06T00:00:00.000Z"), removed)).toBe(
      false,
    );
    expect(isRemoved(progress("b", "2026-12-04T00:00:00.000Z"), removed)).toBe(
      false,
    );
  });
});

describe("syncWriting with removed progress (D224)", () => {
  let storage: MemoryStorage;
  beforeEach(() => {
    storage = new MemoryStorage();
  });

  const fakeCloud = (
    remote: ReturnType<typeof progress>[],
    remoteRemoved: Record<string, string> = {},
  ) =>
    ({
      listProgress: vi.fn(async () => remote),
      saveProgress: vi.fn(async () => undefined),
      removeProgress: vi.fn(async () => undefined),
      getRemoved: vi.fn(async () => remoteRemoved),
      saveRemoved: vi.fn(async () => undefined),
      getNotebook: vi.fn(async () => emptyNotebook()),
      saveNotebook: vi.fn(async () => undefined),
      getSettings: vi.fn(async () => ({})),
      saveSettings: vi.fn(async () => undefined),
      getCustom: vi.fn(async () => []),
      saveCustom: vi.fn(async () => undefined),
      getChats: vi.fn(async () => []),
      saveChats: vi.fn(async () => undefined),
      getLog: vi.fn(async () => ({ entries: {} })),
      saveLog: vi.fn(async () => undefined),
      getDraft: vi.fn(async () => null),
      saveDraft: vi.fn(async () => undefined),
      removeDraft: vi.fn(async () => undefined),
    }) as unknown as WritingCloud & {
      removeProgress: ReturnType<typeof vi.fn>;
      saveRemoved: ReturnType<typeof vi.fn>;
      saveProgress: ReturnType<typeof vi.fn>;
    };

  it("doesn't bring back progress removed on this device", async () => {
    saveLocalRemoved(storage, { a: "2026-12-05T00:00:00.000Z" });
    const cloud = fakeCloud([progress("a", "2026-12-04T00:00:00.000Z")]);
    await syncWriting(storage, cloud);
    expect(listLocalProgress(storage)).toEqual([]);
    expect(cloud.removeProgress).toHaveBeenCalledWith("a");
    expect(cloud.saveRemoved).toHaveBeenCalledWith({
      a: "2026-12-05T00:00:00.000Z",
    });
    expect(cloud.saveProgress).not.toHaveBeenCalled();
  });

  it("removes here what another device removed", async () => {
    saveLocalProgress(storage, progress("a", "2026-12-04T00:00:00.000Z"));
    saveLocalProgress(storage, progress("b", "2026-12-04T00:00:00.000Z"));
    const cloud = fakeCloud([], { a: "2026-12-05T00:00:00.000Z" });
    const changed = await syncWriting(storage, cloud);
    expect(changed).toBe(true);
    expect(listLocalProgress(storage).map((p) => p.promptId)).toEqual(["b"]);
    expect(loadLocalRemoved(storage)).toEqual({
      a: "2026-12-05T00:00:00.000Z",
    });
    expect(storage.getItem(REMOVED_KEY)).not.toBeNull();
    // Only b goes up; a stays gone.
    expect(cloud.saveProgress).toHaveBeenCalledTimes(1);
    expect(cloud.saveProgress.mock.calls[0][0].promptId).toBe("b");
  });

  it("keeps a prompt started again after it was removed", async () => {
    saveLocalProgress(storage, progress("a", "2026-12-06T00:00:00.000Z"));
    const cloud = fakeCloud([], { a: "2026-12-05T00:00:00.000Z" });
    await syncWriting(storage, cloud);
    expect(listLocalProgress(storage).map((p) => p.promptId)).toEqual(["a"]);
  });
});
