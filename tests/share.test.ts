import { describe, expect, it } from "vitest";
import manifest from "@/app/manifest";
import {
  parseShareCreateSource,
  SHARE_PATH,
  shareCreatePath,
  sharedYouTubeId,
  shareField,
} from "@/lib/share";

/** The app as Android's share target (D282). */

describe("sharedYouTubeId", () => {
  it("finds the link the YouTube app puts in the text", () => {
    expect(
      sharedYouTubeId({
        text: "Elon Musk: A future worth getting excited about https://youtu.be/YRvf00NooN8?si=abc",
      }),
    ).toBe("YRvf00NooN8");
  });

  it("reads a browser's url, and watch, shorts, and mobile links", () => {
    expect(
      sharedYouTubeId({ url: "https://m.youtube.com/watch?v=9G5hE_tJIpA" }),
    ).toBe("9G5hE_tJIpA");
    expect(
      sharedYouTubeId({ text: "https://www.youtube.com/shorts/eRsGyueVLvQ" }),
    ).toBe("eRsGyueVLvQ");
  });

  it("is null for anything else", () => {
    expect(sharedYouTubeId({ text: "Just some words" })).toBeNull();
    expect(sharedYouTubeId({ url: "https://news.example/story" })).toBeNull();
    expect(sharedYouTubeId({})).toBeNull();
  });
});

describe("the create page from a share", () => {
  it("round-trips the video, and only a video id", () => {
    const path = shareCreatePath("9G5hE_tJIpA");
    expect(path).toBe("/materials/new?from=share&youtube=9G5hE_tJIpA");
    const query = Object.fromEntries(
      new URL(path, "https://x.invalid").searchParams,
    );
    expect(parseShareCreateSource(query)).toBe("9G5hE_tJIpA");
    expect(
      parseShareCreateSource({ from: "share", youtube: "bad" }),
    ).toBeNull();
    expect(
      parseShareCreateSource({ from: "extension", youtube: "9G5hE_tJIpA" }),
    ).toBeNull();
    expect(shareField(["a", "b"])).toBeNull();
  });

  it("is in the manifest as the share target", () => {
    expect(manifest().share_target).toEqual({
      action: SHARE_PATH,
      method: "GET",
      params: { title: "title", text: "text", url: "url" },
    });
  });
});
