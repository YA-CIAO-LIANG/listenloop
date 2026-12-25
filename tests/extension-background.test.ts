import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { describe, expect, it } from "vitest";

const source = readFileSync("extension/src/background.js", "utf8");

/**
 * A stand-in for Chrome's context menus: calls answer later, like the
 * real ones, and a duplicate id sets runtime.lastError, which counts as
 * the extension's error unless its callback reads it.
 */
function fakeChrome() {
  const items = new Set<string>();
  const unchecked: string[] = [];
  let lastError: { message: string } | undefined;
  let read = false;
  const answer = (error: string | null, callback?: () => void) => {
    setTimeout(() => {
      lastError = error ? { message: error } : undefined;
      read = false;
      callback?.();
      if (lastError && !read) unchecked.push(lastError.message);
      lastError = undefined;
    }, 0);
  };
  const listeners: Record<string, (() => void)[]> = {};
  const event = (name: string) => ({
    addListener: (listener: () => void) => {
      (listeners[name] ??= []).push(listener);
    },
  });
  const chrome = {
    runtime: {
      get lastError() {
        read = true;
        return lastError;
      },
      onInstalled: event("installed"),
      onStartup: event("startup"),
      onMessage: event("message"),
      getURL: (path: string) => path,
    },
    contextMenus: {
      removeAll(callback?: () => void) {
        items.clear();
        answer(null, callback);
      },
      create(item: { id: string }, callback?: () => void) {
        const duplicate = items.has(item.id);
        items.add(item.id);
        answer(
          duplicate ? `Cannot create item with duplicate id ${item.id}` : null,
          callback,
        );
      },
      onClicked: event("clicked"),
    },
    sidePanel: {
      open: async () => {},
      setPanelBehavior: async () => {},
    },
    i18n: { getMessage: () => "Practice" },
    storage: { session: { get: async () => ({}), set: async () => {} } },
    action: { onClicked: event("action") },
  };
  return { chrome, items, unchecked, listeners };
}

describe("the extension's service worker", () => {
  it("makes the selection menu once when install and startup run together", async () => {
    const fake = fakeChrome();
    runInNewContext(source, {
      chrome: fake.chrome,
      importScripts: () => {},
      ListenLoop: { MARK: "listenloop" },
      console,
      setTimeout,
    });
    for (const listener of [
      ...(fake.listeners.installed ?? []),
      ...(fake.listeners.startup ?? []),
    ]) {
      listener();
    }
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect([...fake.items]).toEqual(["practice-selection"]);
    expect(fake.unchecked).toEqual([]);
  });
});
