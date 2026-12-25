import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { runInNewContext } from "node:vm";
import { beforeAll, describe, expect, it } from "vitest";
import {
  EXTENSION_ID,
  extensionCreatePath,
  isExtensionOrigin,
  isSitePath,
  MESSAGE_MARK,
  parseExtensionCreateSource,
  parsePanelMessage,
} from "@/lib/extension";
import { parseYouTubeTranscript } from "@/lib/draft-video";
import {
  configFor,
  folderFor,
  manifestFor,
  parseArgs,
  PRODUCTION_SITE,
} from "@/scripts/extension-build.mts";

/** The browser extension (D280): the site's and the extension's halves. */

type Shared = {
  MARK: string;
  youtubeIdFromUrl: (url: string) => string | null;
  formatTranscript: (segments: { time: string; text: string }[]) => string;
  parseFrameMessage: (data: unknown) => Record<string, unknown> | null;
  isSitePath: (path: unknown) => boolean;
};
let shared: Shared;
const root = join(import.meta.dirname, "..");

beforeAll(() => {
  // A classic script (content scripts can't import): it sets a global.
  const sandbox: { URL: typeof URL; ListenLoop?: Shared } = { URL };
  runInNewContext(
    readFileSync(join(root, "extension/src/shared.js"), "utf8"),
    sandbox,
  );
  shared = sandbox.ListenLoop as Shared;
});

const readJson = (path: string) =>
  JSON.parse(readFileSync(join(root, path), "utf8")) as Record<string, unknown>;

describe("the site's half", () => {
  it("trusts only our extension's pages", () => {
    expect(isExtensionOrigin(`chrome-extension://${EXTENSION_ID}`)).toBe(true);
    expect(
      isExtensionOrigin("chrome-extension://abcdefghijklmnopabcdefghijklmnop"),
    ).toBe(false);
    expect(isExtensionOrigin("https://listenloop-three.vercel.app")).toBe(
      false,
    );
    // Safari (D304): its extension pages, whatever the install's id.
    expect(
      isExtensionOrigin(
        "safari-web-extension://3F2504E0-4F89-11D3-9A0C-0305E82C3301",
      ),
    ).toBe(true);
    expect(isExtensionOrigin("safari-web-extension://evil.example")).toBe(
      false,
    );
  });

  it("reads only the panel's own, well-formed messages", () => {
    const mark = { mark: MESSAGE_MARK };
    expect(parsePanelMessage({ type: "player:ended", request: 3 })).toBeNull();
    expect(
      parsePanelMessage({ ...mark, type: "player:ended", request: 3 }),
    ).toEqual({
      type: "player:ended",
      request: 3,
    });
    expect(
      parsePanelMessage({
        ...mark,
        type: "player:status",
        status: "ready",
        youtubeId: "eRsGyueVLvQ",
      }),
    ).toEqual({
      type: "player:status",
      status: "ready",
      youtubeId: "eRsGyueVLvQ",
    });
    expect(
      parsePanelMessage({ ...mark, type: "player:status", status: "hacked" }),
    ).toBeNull();
    expect(
      parsePanelMessage({ ...mark, type: "player:failed", request: 1 }),
    ).toBeNull();
    expect(parsePanelMessage({ ...mark, type: "eval", code: "x" })).toBeNull();
  });

  it("keeps selected text plain, bounded, and its address http(s) only", () => {
    const message = parsePanelMessage({
      mark: MESSAGE_MARK,
      type: "selection",
      text: `  First line.\r\nSecond line.${"x".repeat(30_000)}`,
      title: "An article",
      url: "javascript:alert(1)",
    });
    expect(message).toMatchObject({
      type: "selection",
      title: "An article",
      url: null,
    });
    const text = message?.type === "selection" ? message.text : null;
    expect(text?.startsWith("First line.\nSecond line.")).toBe(true);
    expect(text?.length).toBe(20_000);
    expect(
      parsePanelMessage({ mark: MESSAGE_MARK, type: "selection", text: "  " }),
    ).toMatchObject({ text: null, url: null });
  });

  it("opens only this site's paths", () => {
    expect(isSitePath("/login?next=%2Fext%2Fsigned-in")).toBe(true);
    expect(isSitePath("//evil.example/x")).toBe(false);
    expect(isSitePath("https://evil.example")).toBe(false);
    expect(isSitePath("/\\evil.example")).toBe(false);
  });

  it("passes the create page its source in the address, never the text", () => {
    expect(extensionCreatePath({ youtubeId: "eRsGyueVLvQ" })).toBe(
      "/materials/new?from=extension&youtube=eRsGyueVLvQ",
    );
    expect(extensionCreatePath({ text: true })).toBe(
      "/materials/new?from=extension&source=text",
    );
    expect(
      parseExtensionCreateSource({ from: "extension", youtube: "eRsGyueVLvQ" }),
    ).toEqual({
      kind: "youtube",
      youtubeId: "eRsGyueVLvQ",
    });
    expect(
      parseExtensionCreateSource({ from: "extension", source: "text" }),
    ).toEqual({
      kind: "text",
    });
    expect(parseExtensionCreateSource({ youtube: "eRsGyueVLvQ" })).toBeNull();
    expect(
      parseExtensionCreateSource({ from: "extension", youtube: "bad" }),
    ).toBeNull();
  });
});

describe("the extension's half", () => {
  it("uses the same marker as the site", () => {
    expect(shared.MARK).toBe(MESSAGE_MARK);
  });

  it("finds the video of YouTube's page addresses", () => {
    const id = "eRsGyueVLvQ";
    for (const url of [
      `https://www.youtube.com/watch?v=${id}&t=30s`,
      `https://m.youtube.com/watch?v=${id}`,
      `https://www.youtube.com/shorts/${id}`,
      `https://youtu.be/${id}?si=abc`,
    ]) {
      expect(shared.youtubeIdFromUrl(url)).toBe(id);
    }
    expect(shared.youtubeIdFromUrl("https://www.youtube.com/")).toBeNull();
    expect(
      shared.youtubeIdFromUrl("https://www.youtube.com/watch?v=short"),
    ).toBeNull();
    expect(
      shared.youtubeIdFromUrl(`https://evil.example/watch?v=${id}`),
    ).toBeNull();
    expect(shared.youtubeIdFromUrl("not a url")).toBeNull();
  });

  it("writes the transcript the way the create form reads it", () => {
    const text = shared.formatTranscript([
      { time: " 0:01 ", text: "\n  Hello there,\n  my friend. " },
      { time: "0:04", text: "How are you?" },
      { time: "Chapter 1", text: "ignored" },
      { time: "1:02:03", text: "" },
    ]);
    expect(text).toBe("0:01\nHello there, my friend.\n0:04\nHow are you?");
    expect(parseYouTubeTranscript(text).map((cue) => cue.text)).toEqual([
      "Hello there, my friend.",
      "How are you?",
    ]);
  });

  it("acts only on the frame's own, well-formed requests", () => {
    const mark = { mark: MESSAGE_MARK };
    expect(
      shared.parseFrameMessage({
        ...mark,
        type: "player:play",
        request: 1,
        youtubeId: "eRsGyueVLvQ",
        start: 1,
        end: 2.5,
      }),
    ).toMatchObject({ type: "player:play", start: 1, end: 2.5 });
    expect(
      shared.parseFrameMessage({
        ...mark,
        type: "player:play",
        request: 1,
        youtubeId: "eRsGyueVLvQ",
        start: 3,
        end: 2,
      }),
    ).toBeNull();
    expect(shared.parseFrameMessage({ type: "player:stop" })).toBeNull();
    expect(
      shared.parseFrameMessage({
        ...mark,
        type: "open",
        path: "//evil.example",
      }),
    ).toBeNull();
    expect(
      shared.parseFrameMessage({ ...mark, type: "open", path: "/login" }),
    ).toEqual({
      type: "open",
      path: "/login",
    });
  });

  it("has every text in both languages, and every key the pages use", () => {
    const zh = readJson("extension/_locales/zh_TW/messages.json");
    const en = readJson("extension/_locales/en/messages.json");
    expect(Object.keys(en).sort()).toEqual(Object.keys(zh).sort());
    const sources = readdirSync(join(root, "extension/src"))
      .map((file) => readFileSync(join(root, "extension/src", file), "utf8"))
      .join("\n");
    const used = [
      ...sources.matchAll(/data-i18n="(\w+)"|(?:getMessage|\bt)\("(\w+)"\)/g),
    ].map((match) => match[1] ?? match[2]);
    expect(used.length).toBeGreaterThan(10);
    for (const key of used) expect(zh).toHaveProperty(key);
    const manifest = readJson("extension/manifest.json");
    for (const match of JSON.stringify(manifest).matchAll(/__MSG_(\w+)__/g)) {
      expect(zh).toHaveProperty(match[1]);
    }
  });

  it("has the key that fixes its id to the one the site trusts", async () => {
    const { key } = readJson("extension/manifest.json") as { key: string };
    const digest = await crypto.subtle.digest(
      "SHA-256",
      Buffer.from(key, "base64"),
    );
    const id = [...new Uint8Array(digest).slice(0, 16)]
      .flatMap((byte) => [byte >> 4, byte & 15])
      .map((nibble) => String.fromCharCode(97 + nibble))
      .join("");
    expect(id).toBe(EXTENSION_ID);
  });
});

describe("npm run extension:build", () => {
  const manifest = readJson("extension/manifest.json");

  it("names the folder so macOS doesn't take it for an app", () => {
    // "listenloop-three.vercel.app" is an application bundle to Finder,
    // and Chrome's "Load unpacked" picker can't choose it.
    expect(folderFor(PRODUCTION_SITE)).toBe("listenloop-three-vercel-app");
    expect(folderFor("http://localhost:3000")).toBe("localhost-3000");
  });

  it("points the extension at the site it's built for", () => {
    const built = manifestFor(
      manifest,
      parseArgs(["--site", "http://localhost:3200"]),
    );
    expect(built.host_permissions).toEqual([
      "https://www.youtube.com/*",
      "http://localhost:3200/*",
    ]);
    expect(built.key).toBe(manifest.key);
    expect(configFor("http://localhost:3200")).toContain(
      '"http://localhost:3200"',
    );
  });

  it("leaves the key out of a store build, which is for a public site", () => {
    const built = manifestFor(manifest, parseArgs(["--store"]));
    expect(built.key).toBeUndefined();
    expect(built.host_permissions).toEqual([
      "https://www.youtube.com/*",
      `${PRODUCTION_SITE}/*`,
    ]);
    expect(() =>
      parseArgs(["--store", "--site", "http://localhost:3000"]),
    ).toThrow();
    expect(() => parseArgs(["--site", "http://evil.example"])).toThrow();
  });
});
