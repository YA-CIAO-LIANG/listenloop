import { runInNewContext } from "node:vm";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { MESSAGE_MARK, parsePanelMessage } from "@/lib/extension";
import {
  formatClock,
  lineAt,
  practiceLines,
  transcriptLines,
  watchTimeKey,
} from "@/lib/extension-watch";
import { isListeningTimeId } from "@/lib/practice-time";

/** The bilingual transcript in the extension's side panel (D281). */

const lines = [
  { start: 0, end: 3, en: "One.", zh: "一。" },
  { start: 3, end: 6, en: "Two.", zh: "二。" },
  { start: 8, end: 10, en: "Three.", zh: null },
];

describe("lineAt", () => {
  it("is the last line that has started, the earlier one between lines", () => {
    expect(lineAt(lines, 0)).toBe(0);
    expect(lineAt(lines, 2.9)).toBe(0);
    expect(lineAt(lines, 3)).toBe(1);
    expect(lineAt(lines, 7)).toBe(1);
    expect(lineAt(lines, 100)).toBe(2);
  });

  it("is null before the first line, or with no lines", () => {
    expect(lineAt([{ ...lines[0], start: 2 }], 1)).toBeNull();
    expect(lineAt([], 5)).toBeNull();
  });
});

describe("the transcript's lines", () => {
  it("reads YouTube's transcript, English only", () => {
    const read = transcriptLines(
      "0:01\nso how does sleep work?\n0:04\nLet's find out together.",
    );
    expect(read.map((line) => [line.start, line.en, line.zh])).toEqual([
      [1, "so how does sleep work?", null],
      [4, "Let's find out together.", null],
    ]);
  });

  it("takes the practice with the most sentences, in order", () => {
    const part = { sentences: [{ start: 3, end: 6, en: "Two.", zh: "二。" }] };
    const full = {
      sentences: [
        { start: 3, end: 6, en: "Two.", zh: "二。" },
        { start: 0, end: 3, en: "One.", zh: "一。" },
      ],
    };
    expect(practiceLines([part, full]).map((line) => line.en)).toEqual([
      "One.",
      "Two.",
    ]);
    expect(practiceLines([])).toEqual([]);
  });

  it("writes times as YouTube does", () => {
    expect(formatClock(5.7)).toBe("0:05");
    expect(formatClock(65)).toBe("1:05");
    expect(formatClock(3723)).toBe("1:02:03");
  });

  it("counts watching a video with no practice as listening time", () => {
    expect(watchTimeKey("9G5hE_tJIpA")).toBe("yt-9G5hE_tJIpA");
    expect(isListeningTimeId(watchTimeKey("9G5hE_tJIpA"))).toBe(true);
  });
});

describe("the messages", () => {
  it("passes the tab's time to the page, well-formed only", () => {
    const mark = { mark: MESSAGE_MARK };
    expect(
      parsePanelMessage({
        ...mark,
        type: "player:time",
        youtubeId: "9G5hE_tJIpA",
        time: 8.2,
        playing: true,
      }),
    ).toEqual({
      type: "player:time",
      youtubeId: "9G5hE_tJIpA",
      time: 8.2,
      playing: true,
    });
    for (const time of [-1, Number.NaN, "8"]) {
      expect(
        parsePanelMessage({
          ...mark,
          type: "player:time",
          youtubeId: "9G5hE_tJIpA",
          time,
        }),
      ).toBeNull();
    }
  });

  it("the panel accepts watch, unwatch, and seek from the page", () => {
    const sandbox: {
      URL: typeof URL;
      ListenLoop?: { parseFrameMessage: (data: unknown) => unknown };
    } = { URL };
    runInNewContext(
      readFileSync(
        join(import.meta.dirname, "../extension/src/shared.js"),
        "utf8",
      ),
      sandbox,
    );
    const parse = sandbox.ListenLoop!.parseFrameMessage;
    const mark = { mark: MESSAGE_MARK };
    expect(
      parse({ ...mark, type: "player:watch", youtubeId: "9G5hE_tJIpA" }),
    ).toEqual({ type: "player:watch", youtubeId: "9G5hE_tJIpA" });
    expect(parse({ ...mark, type: "player:unwatch" })).toEqual({
      type: "player:unwatch",
    });
    expect(
      parse({
        ...mark,
        type: "player:seek",
        youtubeId: "9G5hE_tJIpA",
        time: 4,
      }),
    ).toEqual({ type: "player:seek", youtubeId: "9G5hE_tJIpA", time: 4 });
    expect(
      parse({
        ...mark,
        type: "player:seek",
        youtubeId: "9G5hE_tJIpA",
        time: -4,
      }),
    ).toBeNull();
    expect(
      parse({ ...mark, type: "player:watch", youtubeId: "bad" }),
    ).toBeNull();
    // Captions for the video (D300): well-formed lines only, text capped.
    expect(
      parse({
        ...mark,
        type: "captions:set",
        youtubeId: "9G5hE_tJIpA",
        lines: [
          { start: 1, end: 3, en: "Hello", zh: "你好" },
          { start: "x", end: 3, en: "bad" },
          { start: 4, end: 6, en: "x".repeat(900) },
        ],
      }),
    ).toEqual({
      type: "captions:set",
      youtubeId: "9G5hE_tJIpA",
      lines: [
        { start: 1, end: 3, en: "Hello", zh: "你好" },
        { start: 4, end: 6, en: "x".repeat(500), zh: null },
      ],
      size: "medium",
    });
    // Word glosses, notes, size (D305); a Chinese-only line is kept.
    expect(
      parse({
        ...mark,
        type: "captions:set",
        youtubeId: "9G5hE_tJIpA",
        size: "large",
        lines: [
          {
            start: 1,
            end: 3,
            en: "fancy ones",
            zh: null,
            parts: [{ text: "fancy", gloss: "花俏的" }, { text: " ones" }, 7],
            notes: [{ word: "fancy", pos: "adj.", zh: "花俏的" }, 3, "old"],
          },
          { start: 4, end: 6, en: null, zh: "只有中文" },
          { start: 7, end: 8, en: null, zh: null },
        ],
      }),
    ).toEqual({
      type: "captions:set",
      youtubeId: "9G5hE_tJIpA",
      size: "large",
      lines: [
        {
          start: 1,
          end: 3,
          en: "fancy ones",
          zh: null,
          parts: [
            { text: "fancy", gloss: "花俏的" },
            { text: " ones", gloss: null },
          ],
          notes: [
            { word: "fancy", pos: "adj.", zh: "花俏的" },
            { word: "old", pos: null, zh: "" },
          ],
        },
        { start: 4, end: 6, en: null, zh: "只有中文" },
      ],
    });
    expect(
      parse({
        ...mark,
        type: "captions:set",
        youtubeId: "9G5hE_tJIpA",
        size: "huge",
        lines: [],
      }),
    ).toMatchObject({ size: "medium" });
    // The article's highlighter (D306): a sentence, capped, or null.
    expect(
      parse({ ...mark, type: "page:highlight", text: "x".repeat(3000) }),
    ).toEqual({ type: "page:highlight", text: "x".repeat(2000) });
    expect(parse({ ...mark, type: "page:highlight", text: null })).toEqual({
      type: "page:highlight",
      text: null,
    });
    expect(parse({ ...mark, type: "page:highlight", text: 5 })).toBeNull();
    expect(
      parse({ ...mark, type: "captions:set", youtubeId: "9G5hE_tJIpA" }),
    ).toBeNull();
  });
});

describe("practiceLines with another language (D301)", () => {
  it("shows the lines that aren't practiced, in time order", () => {
    expect(
      practiceLines([
        {
          sentences: [{ start: 4, end: 6, en: "Welcome.", zh: "歡迎。" }],
          otherLanguage: [{ start: 0, end: 2, en: "Hola.", zh: "你好。" }],
        },
      ]).map((line) => line.en),
    ).toEqual(["Hola.", "Welcome."]);
  });
});
