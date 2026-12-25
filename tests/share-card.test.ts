import { describe, expect, it } from "vitest";
import {
  drawShareCard,
  SHARE_CARD_COLORS,
  SHARE_CARD_WRITING_ACCENT,
  wrapText,
  type CardContext,
  type ShareCardText,
} from "@/lib/share-card";

/** The progress share card (D110), drawn on a stand-in canvas. */
function fakeContext() {
  const texts: string[] = [];
  const ctx = {
    fillStyle: "",
    font: "",
    textAlign: "left",
    textBaseline: "alphabetic",
    fillRect: () => {},
    beginPath: () => {},
    arc: () => {},
    fill: () => {},
    // 20 px per character.
    measureText: (text: string) => ({ width: [...text].length * 20 }),
    fillText: (text: string) => {
      texts.push(text);
    },
  } as unknown as CardContext;
  return { ctx, texts };
}

const card: ShareCardText = {
  heading: "我的 7 天英文聽力進步",
  day1Label: "第 1 天",
  day7Label: "第 7 天",
  day1: "62%",
  day7: "88%",
  change: "進步 26 個百分點",
  improved: true,
  title: "Ordering Coffee at a Busy Café",
  titleZh: "在忙碌的咖啡店點餐",
  site: "listenloop-three.vercel.app",
};

/** Every fillStyle the card sets, in order. */
function fills(text: ShareCardText): string[] {
  const seen: string[] = [];
  const { ctx } = fakeContext();
  const spy = new Proxy(ctx, {
    set(target, prop, value) {
      if (prop === "fillStyle") seen.push(String(value));
      return Reflect.set(target, prop, value);
    },
  });
  drawShareCard(spy, text);
  return seen;
}

describe("the share card's accent (D297)", () => {
  it("is listening's orange by default", () => {
    expect(fills(card)).toContain(SHARE_CARD_COLORS.accent);
  });
  it("is WritingLoop's teal when asked, with no orange left", () => {
    const seen = fills({ ...card, accent: SHARE_CARD_WRITING_ACCENT });
    expect(seen).toContain(SHARE_CARD_WRITING_ACCENT);
    expect(seen).not.toContain(SHARE_CARD_COLORS.accent);
  });
});

describe("the share card", () => {
  it("has the scores, the change, the titles, and the site", () => {
    const { ctx, texts } = fakeContext();
    drawShareCard(ctx, card);
    for (const part of [
      "ListenLoop",
      card.heading,
      "62%",
      "88%",
      card.change,
      card.titleZh,
      card.site,
    ]) {
      expect(texts).toContain(part);
    }
    expect(texts.join(" ")).toContain("Ordering Coffee");
  });

  it("wraps long titles and cuts them at the last line", () => {
    const { ctx } = fakeContext();
    expect(wrapText(ctx, "one two three four", 200, 3)).toEqual([
      "one two",
      "three four",
    ]);
    const cut = wrapText(ctx, "aaaa bbbb cccc dddd eeee", 100, 2);
    expect(cut).toHaveLength(2);
    expect(cut[1].endsWith("…")).toBe(true);
    // Chinese has no spaces: it wraps between characters.
    expect(wrapText(ctx, "在忙碌的咖啡店點餐", 100, 3)).toEqual([
      "在忙碌的咖",
      "啡店點餐",
    ]);
  });
});
