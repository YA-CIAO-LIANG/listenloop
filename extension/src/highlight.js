// The article highlighter (D306): injected by the side panel into the
// page the practiced text came from (chrome.scripting), where it stays as
// globalThis.markSentence for the sentences after.

/**
 * Marks the first place the
 * page shows `text` with the CSS Custom Highlight API, which draws over
 * the page without changing it, and scrolls it into view; null clears.
 */
// eslint-disable-next-line @typescript-eslint/no-unused-vars
function markSentence(text) {
  const NAME = "listenloop-sentence";
  const STYLE_ID = "listenloop-highlight-style";
  if (!globalThis.CSS?.highlights || typeof Highlight !== "function") return;
  CSS.highlights.delete(NAME);
  if (!text) return;
  if (!document.getElementById(STYLE_ID)) {
    const style = document.createElement("style");
    style.id = STYLE_ID;
    style.textContent = `::highlight(${NAME}) { background-color: rgba(255, 196, 120, 0.55); color: inherit; }`;
    document.head.append(style);
  }
  // The page's visible text, every character mapped back to its node.
  const fold = (char) =>
    /\s/.test(char)
      ? " "
      : char
          .replace(/[\u2018\u2019\u2032]/, "'")
          .replace(/[\u201C\u201D\u2033]/, '"')
          .toLowerCase()
          .charAt(0);
  const nodes = [];
  let flat = "";
  const walker = document.createTreeWalker(
    document.body,
    NodeFilter.SHOW_TEXT,
    {
      acceptNode(node) {
        const parent = node.parentElement;
        if (
          !parent ||
          /^(SCRIPT|STYLE|NOSCRIPT|TEXTAREA)$/.test(parent.tagName)
        ) {
          return NodeFilter.FILTER_REJECT;
        }
        return NodeFilter.FILTER_ACCEPT;
      },
    },
  );
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const value = node.nodeValue ?? "";
    for (let i = 0; i < value.length; i++) {
      const char = fold(value[i]);
      // One space for a run of white space.
      if (char === " " && flat.endsWith(" ")) continue;
      flat += char;
      nodes.push([node, i]);
    }
  }
  const wanted = [...text.trim()].map(fold).join("").replace(/ +/g, " ");
  if (!wanted) return;
  let at = flat.indexOf(wanted);
  let length = wanted.length;
  if (at < 0 && wanted.length > 40) {
    // Cut or reworded at the end: the sentence's start is enough.
    at = flat.indexOf(wanted.slice(0, 40));
    if (at >= 0) {
      // On to the page's end of that sentence, or at least of the word.
      const rest = flat.slice(at + 40, at + Math.ceil(wanted.length * 1.5));
      const stop = rest.search(/[.!?]['"]?( |$)/);
      const word = rest.search(/[ ,;:]/);
      length =
        40 +
        (stop >= 0
          ? rest.slice(stop).match(/^[.!?]['"]?/)[0].length + stop
          : word >= 0
            ? word
            : rest.length);
    }
  }
  if (at < 0) return;
  const [startNode, startOffset] = nodes[at];
  const [endNode, endOffset] = nodes[at + length - 1];
  const range = document.createRange();
  range.setStart(startNode, startOffset);
  range.setEnd(endNode, endOffset + 1);
  CSS.highlights.set(NAME, new Highlight(range));
  const box = range.getBoundingClientRect();
  if (box.top < 80 || box.bottom > innerHeight - 80) {
    const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
    scrollBy({
      top: box.top - innerHeight / 3,
      behavior: reduce ? "auto" : "smooth",
    });
  }
}
