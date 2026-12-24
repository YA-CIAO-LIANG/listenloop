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

  function finish(kind) {
    if (!playing) return;
    const { request, timer, video, onPause } = playing;
    playing = null;
    window.clearInterval(timer);
    video.removeEventListener("pause", onPause);
    if (kind === "ended") {
      video.pause();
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
    video.currentTime = start;
    try {
      await video.play();
    } catch {
      return { ok: false, status: "blocked" };
    }
    // The learner pausing in the tab ends the sentence without "ended".
    const onPause = () => {
      if (playing?.request === request) finish("stopped");
    };
    const timer = window.setInterval(() => {
      if (video.currentTime >= end) finish("ended");
    }, POLL_MS);
    playing = { request, timer, video, onPause };
    video.addEventListener("pause", onPause);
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
    const video = playing?.video;
    finish("silent");
    video?.pause();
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
