// Helpers shared by the side panel, the background worker, and the
// YouTube content script (D280). A classic script, not a module: content
// scripts can't import, so this sets globalThis.ListenLoop. The site's
// half of the messages is lib/extension.ts; keep the two in step.
(function (root) {
  "use strict";

  /** Every message carries this marker (lib/extension.ts MESSAGE_MARK). */
  const MARK = "listenloop-extension";

  /** The id of a YouTube video page ("watch", "shorts", or youtu.be). */
  function youtubeIdFromUrl(value) {
    let url;
    try {
      url = new URL(value);
    } catch {
      return null;
    }
    const host = url.hostname.replace(/^(www|m)\./, "");
    let id = null;
    if (host === "youtube.com") {
      if (url.pathname === "/watch") id = url.searchParams.get("v");
      else {
        const match = /^\/(?:shorts|embed|live)\/([\w-]{11})/.exec(
          url.pathname,
        );
        id = match ? match[1] : null;
      }
    } else if (host === "youtu.be") {
      id = url.pathname.slice(1, 12);
    }
    return id && /^[\w-]{11}$/.test(id) ? id : null;
  }

  /** "1:05" style times only; anything else isn't a transcript line. */
  const TIME = /^(?:\d+:)?\d{1,2}:\d{2}$/;

  /**
   * Transcript segments ({ time: "0:01", text: "Words" }) as the text a
   * learner copies from YouTube's "Show transcript": a time line, then its
   * words (lib/draft-video.ts parseYouTubeTranscript reads it).
   */
  function formatTranscript(segments) {
    return segments
      .map((segment) => ({
        time: String(segment.time ?? "").trim(),
        text: String(segment.text ?? "")
          .replace(/\s+/g, " ")
          .trim(),
      }))
      .filter((segment) => TIME.test(segment.time) && segment.text)
      .map((segment) => `${segment.time}\n${segment.text}`)
      .join("\n");
  }

  /** The frame's messages the panel acts on, or null (lib/extension.ts). */
  function parseFrameMessage(data) {
    if (!data || typeof data !== "object" || data.mark !== MARK) return null;
    const isId = (value) =>
      typeof value === "string" && /^[\w-]{11}$/.test(value);
    const isTime = (value) =>
      typeof value === "number" && Number.isFinite(value) && value >= 0;
    switch (data.type) {
      case "player:play":
        return isId(data.youtubeId) &&
          Number.isInteger(data.request) &&
          isTime(data.start) &&
          isTime(data.end) &&
          data.end > data.start
          ? {
              type: data.type,
              request: data.request,
              youtubeId: data.youtubeId,
              start: data.start,
              end: data.end,
            }
          : null;
      case "player:stop":
      case "player:unwatch":
      case "selection:get":
        return { type: data.type };
      case "captions:set": {
        if (!isId(data.youtubeId) || !Array.isArray(data.lines)) return null;
        const text = (value, max) =>
          typeof value === "string" ? value.slice(0, max) : null;
        const list = (value, max, each) =>
          Array.isArray(value)
            ? value.slice(0, max).map(each).filter(Boolean)
            : undefined;
        const lines = data.lines
          .slice(0, 3000)
          .filter(
            (line) =>
              line &&
              isTime(line.start) &&
              isTime(line.end) &&
              (typeof line.en === "string" || typeof line.zh === "string"),
          )
          .map((line) => ({
            start: line.start,
            end: line.end,
            en: text(line.en, 500),
            zh: text(line.zh, 500),
            // A word with its Chinese over it (D305).
            parts: list(line.parts, 80, (part) =>
              part && typeof part.text === "string"
                ? { text: part.text.slice(0, 200), gloss: text(part.gloss, 60) }
                : null,
            ),
            // Its words explained (D305).
            // Each { word, pos, zh }; an older page's "word (pos) 中文"
            // string stays a word with no part of speech.
            notes: list(line.notes, 12, (note) => {
              if (typeof note === "string") {
                return note
                  ? { word: note.slice(0, 200), pos: null, zh: "" }
                  : null;
              }
              return note &&
                typeof note.word === "string" &&
                typeof note.zh === "string"
                ? {
                    word: note.word.slice(0, 80),
                    pos: text(note.pos, 20),
                    zh: note.zh.slice(0, 120),
                  }
                : null;
            }),
          }));
        const size = ["small", "medium", "large"].includes(data.size)
          ? data.size
          : "medium";
        return { type: data.type, youtubeId: data.youtubeId, lines, size };
      }
      case "player:seek":
        return isId(data.youtubeId) && isTime(data.time)
          ? { type: data.type, youtubeId: data.youtubeId, time: data.time }
          : null;
      case "player:check":
      case "player:watch":
      case "transcript:get":
        return isId(data.youtubeId)
          ? { type: data.type, youtubeId: data.youtubeId }
          : null;
      case "page:highlight":
        return typeof data.text === "string" || data.text === null
          ? {
              type: data.type,
              text:
                typeof data.text === "string" ? data.text.slice(0, 2000) : null,
            }
          : null;
      case "open":
        return isSitePath(data.path)
          ? { type: data.type, path: data.path }
          : null;
      default:
        return null;
    }
  }

  /** A path on the site ("/login?next=…"), never another host. */
  function isSitePath(path) {
    return (
      typeof path === "string" &&
      /^\/(?!\/)[\w\-./?=&%]*$/.test(path) &&
      !path.includes("\\")
    );
  }

  root.ListenLoop = {
    MARK,
    youtubeIdFromUrl,
    formatTranscript,
    parseFrameMessage,
    isSitePath,
  };
})(globalThis);
