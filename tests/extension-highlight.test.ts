// @vitest-environment jsdom
import { readFileSync } from "node:fs";
import { beforeEach, describe, expect, it } from "vitest";

const source = readFileSync("extension/src/highlight.js", "utf8");

type Marked = { ranges: Range[] };
const highlights = new Map<string, Marked>();

beforeEach(() => {
  highlights.clear();
  document.body.innerHTML = `
    <article>
      <p>Pope Leo XIV has highlighted the suffering of <b>children</b> in Gaza.</p>
      <p>\u201CThe baby Jesus is born in the gloom of the night,\u201D the Pope said.</p>
    </article>`;
  Object.assign(globalThis, {
    CSS: { highlights },
    Highlight: class {
      ranges: Range[];
      constructor(...ranges: Range[]) {
        this.ranges = ranges;
      }
    },
    scrollBy: () => {},
  });
  // Ranges have no layout in jsdom.
  Range.prototype.getBoundingClientRect = () =>
    ({ top: 200, bottom: 220 }) as DOMRect;
  // A classic script: its function becomes a global, as in the page.
  (0, eval)(source);
});

const mark = (text: string | null) =>
  (
    globalThis as unknown as { markSentence: (t: string | null) => void }
  ).markSentence(text);
const marked = () =>
  highlights.get("listenloop-sentence")?.ranges[0]?.toString() ?? null;

describe("the article highlighter (D306)", () => {
  it("marks the sentence across the page's elements", () => {
    mark("Pope Leo XIV has highlighted the suffering of children in Gaza.");
    expect(marked()).toBe(
      "Pope Leo XIV has highlighted the suffering of children in Gaza.",
    );
  });

  it("matches curly quotes, spacing, and case", () => {
    mark(
      '"the baby jesus is born   in the gloom of the night," the Pope said.',
    );
    expect(marked()).toBe(
      "\u201CThe baby Jesus is born in the gloom of the night,\u201D the Pope said.",
    );
  });

  it("finds a reworded sentence by its start", () => {
    mark(
      "Pope Leo XIV has highlighted the suffering of kids everywhere today.",
    );
    // On to the page's end of that sentence.
    expect(marked()).toBe(
      "Pope Leo XIV has highlighted the suffering of children in Gaza.",
    );
  });

  it("marks nothing for text the page doesn't have, and clears", () => {
    mark("Pope Leo XIV has highlighted the suffering of children in Gaza.");
    mark("Nothing like this is on the page.");
    expect(marked()).toBeNull();
    mark("Pope Leo XIV has highlighted the suffering of children in Gaza.");
    mark(null);
    expect(marked()).toBeNull();
  });
});
