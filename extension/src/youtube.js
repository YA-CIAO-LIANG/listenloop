// On YouTube pages (D280): plays the side panel's sentences in the page's
// own video (seek to the start, play, pause at the end), reads the
// transcript YouTube shows, and adds a "Practice with ListenLoop" button.
// Nothing is drawn on the player itself, and nothing is downloaded: the
// transcript is the text YouTube's own "Show transcript" panel shows.
(function () {
  "use strict";
  const { MARK, youtubeIdFromUrl, formatTranscript } = globalThis.ListenLoop;

  /** How often to check whether the sentence's end has been reached. */
  const POLL_MS = 40;

  const currentId = () => youtubeIdFromUrl(location.href);
  const mainVideo = () =>
    document.querySelector("video.html5-main-video") ??
    document.querySelector("#movie_player video") ??
    document.querySelector("video");

  /** The sentence playing now: its request number and end. */
  let playing = null;

  function send(message) {
    chrome.runtime.sendMessage({ mark: MARK, ...message }).catch(() => {});
  }

  /** After a sentence ends, YouTube resuming within this time is undone. */
  const HOLD_MS = 1_500;
  let holdUntil = 0;
  let holdVideo = null;

  /** Pause through YouTube's own player too (src/youtube-main.js, D302). */
  function pauseVideo(video) {
    video.pause();
    document.dispatchEvent(new CustomEvent("listenloop:pause"));
  }

  // The sentence is over: the video stays paused, even if the player
  // tries to carry on (it sometimes resumes after a pause from outside).
  function onHeldPlay() {
    if (playing || !holdVideo) return;
    if (Date.now() < holdUntil) pauseVideo(holdVideo);
  }

  function hold(video) {
    holdVideo?.removeEventListener("playing", onHeldPlay);
    holdVideo = video;
    holdUntil = Date.now() + HOLD_MS;
    video.addEventListener("playing", onHeldPlay);
  }

  function release() {
    holdUntil = 0;
  }

  function finish(kind) {
    if (!playing) return;
    const { request, timer, video, onPause, onTime, onPlay } = playing;
    playing = null;
    window.clearInterval(timer);
    video.removeEventListener("pause", onPause);
    video.removeEventListener("timeupdate", onTime);
    video.removeEventListener("playing", onPlay);
    if (kind === "ended") {
      pauseVideo(video);
      hold(video);
      send({ type: "tab:ended", request });
    } else if (kind === "stopped") {
      send({ type: "tab:stopped", request });
    }
  }

  async function play({ request, youtubeId, start, end }) {
    finish("replaced");
    const video = mainVideo();
    if (currentId() !== youtubeId || !video) {
      return { ok: false, status: "otherVideo" };
    }
    // An ad is playing: the sentence would be the ad's time, not the video's.
    if (document.querySelector("#movie_player.ad-showing")) {
      return { ok: false, status: "ad" };
    }
    release();
    video.currentTime = start;
    try {
      await video.play();
    } catch {
      return { ok: false, status: "blocked" };
    }
    // The learner pausing in the tab (D305): the sentence waits, and goes
    // on to its end when they press play again in it. Played from
    // somewhere else, it's over without an end.
    const onPause = () => {
      if (playing?.request !== request || playing.paused) return;
      playing.paused = true;
      send({ type: "tab:paused", request });
    };
    const onPlay = () => {
      if (playing?.request !== request || !playing.paused) return;
      const at = video.currentTime;
      if (at < start - 1 || at >= end) {
        finish("stopped");
        return;
      }
      playing.paused = false;
      send({ type: "tab:resumed", request });
    };
    // Checked often, and on every time update, so it stops on time.
    const check = () => {
      if (
        playing?.request === request &&
        !playing.paused &&
        video.currentTime >= end
      ) {
        finish("ended");
      }
    };
    const timer = window.setInterval(check, POLL_MS);
    playing = {
      request,
      timer,
      video,
      onPause,
      onTime: check,
      onPlay,
      paused: false,
    };
    video.addEventListener("pause", onPause);
    video.addEventListener("playing", onPlay);
    video.addEventListener("timeupdate", check);
    return { ok: true };
  }

  /** Where the tab's video is, for the bilingual transcript (D281). */
  function time() {
    const video = mainVideo();
    if (!video) return { youtubeId: currentId(), time: null, playing: false };
    const ad = !!document.querySelector("#movie_player.ad-showing");
    return {
      youtubeId: currentId(),
      // During an ad the time is the ad's: no sentence is "now".
      time: ad ? null : video.currentTime,
      playing: !ad && !video.paused && !video.ended,
    };
  }

  /** A sentence tapped in the transcript: play on from its start. */
  async function seek({ youtubeId, time: to }) {
    finish("replaced");
    release();
    const video = mainVideo();
    if (currentId() !== youtubeId || !video) return { ok: false };
    video.currentTime = to;
    try {
      await video.play();
    } catch {
      return { ok: false, status: "blocked" };
    }
    return { ok: true };
  }

  function stop() {
    const video = playing?.video ?? mainVideo();
    finish("silent");
    if (video && !video.paused) pauseVideo(video);
  }

  // ---- The transcript YouTube shows ("Show transcript") ----

  const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

  /** The transcript panel's lines, in either of YouTube's two layouts. */
  function transcriptSegments() {
    const rows = document.querySelectorAll(
      "ytd-transcript-segment-renderer, transcript-segment-view-model",
    );
    return [...rows].map((row) => {
      const time =
        row.querySelector(".segment-timestamp, [class*='Timestamp']")
          ?.textContent ?? "";
      const text =
        row.querySelector(
          ".segment-text, [class*='SegmentText'], span[role='text']",
        )?.textContent ?? "";
      return { time, text };
    });
  }

  function transcriptButton() {
    return document.querySelector(
      "ytd-video-description-transcript-section-renderer button",
    );
  }

  async function readTranscript(youtubeId) {
    if (currentId() !== youtubeId) return null;
    let segments = transcriptSegments();
    if (segments.length === 0) {
      let button = transcriptButton();
      if (!button) {
        // The button sits in the description: expand it first.
        document.querySelector("#description-inline-expander #expand")?.click();
        await wait(400);
        button = transcriptButton();
      }
      if (!button) return null;
      button.click();
      for (let tries = 0; tries < 40 && segments.length === 0; tries++) {
        await wait(250);
        segments = transcriptSegments();
      }
    }
    const text = formatTranscript(segments);
    return text || null;
  }

  chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
    if (message?.mark !== MARK) return;
    switch (message.type) {
      case "tab:status":
        sendResponse({ youtubeId: currentId(), hasVideo: !!mainVideo() });
        return;
      case "tab:play":
        play(message).then(sendResponse);
        return true;
      case "tab:time":
        sendResponse(time());
        return;
      case "tab:seek":
        seek(message).then(sendResponse);
        return true;
      case "tab:captions":
        if (Array.isArray(message.lines)) setCaptions(message);
        sendResponse({ ok: true });
        return;
      case "tab:stop":
        stop();
        sendResponse({ ok: true });
        return;
      case "tab:transcript":
        readTranscript(message.youtubeId)
          .catch(() => null)
          .then((text) => sendResponse({ text }));
        return true;
    }
  });

  // ---- Bilingual captions on the video (D300) ----
  // Drawn inside the player, at the bottom, like YouTube's own captions:
  // the English line, the Chinese under it. Never catches a click (the
  // player's controls stay usable), hidden during ads and when the
  // learner's practice in the panel would show the answer.

  const CAPTIONS_ID = "listenloop-captions";
  /** Caption text size (D305): its font, scaled with the player. */
  const CAPTION_FONTS = {
    // Bigger than at first: Joe found the default small (D312).
    small: "clamp(14px, 2.2vw, 26px)",
    medium: "clamp(16px, 2.8vw, 34px)",
    large: "clamp(18px, 3.4vw, 42px)",
  };
  /** The captions set for a video: { youtubeId, lines, size }, or null. */
  let captions = null;
  let captionsTimer = null;
  let shownIndex = -2;

  function lineAt(lines, time) {
    let low = 0;
    let high = lines.length - 1;
    let found = -1;
    while (low <= high) {
      const middle = (low + high) >> 1;
      if (lines[middle].start <= time) {
        found = middle;
        low = middle + 1;
      } else {
        high = middle - 1;
      }
    }
    // Past a line's end by a moment (a pause between lines): nothing.
    if (found >= 0 && time > lines[found].end + 0.6) return -1;
    return found;
  }

  function captionsBox() {
    let box = document.getElementById(CAPTIONS_ID);
    const player = document.getElementById("movie_player");
    if (!player) return null;
    if (!box) {
      box = document.createElement("div");
      box.id = CAPTIONS_ID;
      box.setAttribute("aria-hidden", "true");
      Object.assign(box.style, {
        position: "absolute",
        left: "50%",
        bottom: "12%",
        transform: "translateX(-50%)",
        maxWidth: "86%",
        zIndex: "40",
        pointerEvents: "none",
        textAlign: "center",
        font: "500 clamp(14px, 2.2vw, 26px)/1.35 system-ui, sans-serif",
      });
    }
    box.style.fontSize = CAPTION_FONTS[captions?.size] ?? CAPTION_FONTS.medium;
    if (box.parentElement !== player) player.append(box);
    return box;
  }

  /**
   * A caption line: `text`, or `parts` with each word's Chinese drawn over
   * it (ruby, D305) like Immersive Translate's word glosses.
   */
  function line(text, size, parts) {
    const span = document.createElement("span");
    if (parts?.length) {
      for (const part of parts) {
        if (!part.gloss) {
          span.append(part.text);
          continue;
        }
        const ruby = document.createElement("ruby");
        ruby.append(part.text);
        const gloss = document.createElement("rt");
        gloss.textContent = part.gloss;
        Object.assign(gloss.style, {
          fontSize: "0.62em",
          color: "#FFC48A",
          fontWeight: "400",
        });
        ruby.append(gloss);
        span.append(ruby);
      }
      span.style.lineHeight = "1.9";
    } else {
      span.textContent = text;
    }
    Object.assign(span.style, {
      display: "inline-block",
      margin: "2px 0",
      padding: "2px 10px",
      borderRadius: "4px",
      background: "rgba(8, 8, 8, 0.75)",
      color: "#FFFFFF",
      fontSize: size,
      whiteSpace: "pre-wrap",
    });
    const row = document.createElement("div");
    row.append(span);
    return row;
  }

  function drawCaptions() {
    const video = mainVideo();
    const box = captionsBox();
    if (!box) return;
    const ad = !!document.querySelector("#movie_player.ad-showing");
    const index =
      !captions || ad || !video || currentId() !== captions.youtubeId
        ? -1
        : lineAt(captions.lines, video.currentTime);
    if (index === shownIndex) return;
    shownIndex = index;
    box.replaceChildren();
    if (index < 0) return;
    const { en, zh, parts, notes } = captions.lines[index];
    if (en) box.append(line(en, "1em", parts));
    if (zh) box.append(line(zh, "0.92em"));
    // Its words explained (D305): one tidy card per word (D312).
    if (notes?.length) box.append(noteRow(notes));
  }

  /**
   * The words of a line explained, one card each: the word in orange, its
   * part of speech in grey, its Chinese in white (D312).
   */
  function noteRow(notes) {
    const row = document.createElement("div");
    Object.assign(row.style, {
      display: "flex",
      flexWrap: "wrap",
      justifyContent: "center",
      gap: "6px",
      marginTop: "4px",
      fontSize: "0.8em",
    });
    for (const { word, pos, zh } of notes) {
      const card = document.createElement("span");
      Object.assign(card.style, {
        display: "inline-flex",
        alignItems: "baseline",
        gap: "6px",
        padding: "3px 10px",
        borderRadius: "4px",
        background: "rgba(8, 8, 8, 0.8)",
        borderLeft: "3px solid #E8590C",
        whiteSpace: "nowrap",
      });
      const head = document.createElement("span");
      head.textContent = word;
      Object.assign(head.style, { color: "#FFB36B", fontWeight: "600" });
      card.append(head);
      if (pos) {
        const kind = document.createElement("span");
        kind.textContent = pos;
        Object.assign(kind.style, {
          color: "#B8B8B8",
          fontStyle: "italic",
          fontSize: "0.85em",
        });
        card.append(kind);
      }
      if (zh) {
        const meaning = document.createElement("span");
        meaning.textContent = zh;
        meaning.style.color = "#FFFFFF";
        card.append(meaning);
      }
      row.append(card);
    }
    return row;
  }

  function setCaptions({ youtubeId, lines, size }) {
    captions = lines.length > 0 ? { youtubeId, lines, size } : null;
    shownIndex = -2;
    window.clearInterval(captionsTimer);
    captionsTimer = null;
    if (captions) {
      captionsTimer = window.setInterval(drawCaptions, 200);
      drawCaptions();
    } else {
      document.getElementById(CAPTIONS_ID)?.remove();
    }
  }

  // Another video: its captions aren't these.
  document.addEventListener("yt-navigate-finish", () => {
    if (captions && currentId() !== captions.youtubeId) {
      setCaptions({ youtubeId: captions.youtubeId, lines: [] });
    }
  });

  // ---- "Practice with ListenLoop" on video pages ----

  const BUTTON_ID = "listenloop-practice-button";

  function placeButton() {
    const existing = document.getElementById(BUTTON_ID);
    const show = currentId() !== null && !document.fullscreenElement;
    if (!show) {
      existing?.remove();
      return;
    }
    if (existing) return;
    const button = document.createElement("button");
    button.id = BUTTON_ID;
    button.type = "button";
    button.textContent = chrome.i18n.getMessage("practiceButton");
    // Fixed in the page's corner, outside the player (no overlays on it).
    Object.assign(button.style, {
      position: "fixed",
      right: "16px",
      bottom: "16px",
      zIndex: "2000",
      padding: "10px 16px",
      minHeight: "44px",
      borderRadius: "4px",
      border: "1px solid #E8590C",
      background: "#FFFFFF",
      color: "#A63D09",
      font: "500 14px/1.4 system-ui, sans-serif",
      cursor: "pointer",
      boxShadow: "0 1px 3px rgba(0,0,0,0.15)",
    });
    button.addEventListener("click", () => {
      chrome.runtime
        .sendMessage({ mark: MARK, type: "panel:open" })
        .then((answer) => {
          if (!answer?.ok) alert(chrome.i18n.getMessage("openFromToolbar"));
        })
        .catch(() => {});
    });
    document.body.append(button);
  }

  // YouTube changes videos without loading a page.
  document.addEventListener("yt-navigate-finish", placeButton);
  document.addEventListener("fullscreenchange", placeButton);
  window.addEventListener("popstate", placeButton);
  placeButton();
})();
