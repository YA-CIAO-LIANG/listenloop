// The side panel (D280): shows the ListenLoop site in a frame, picked for
// the window's tab (a YouTube video, selected text, or the start page),
// and passes the frame's requests on: playing sentences in the YouTube
// tab, reading its transcript, handing over the selected text, and
// opening pages (signing in) in a new tab.
(function () {
  "use strict";
  const { MARK, youtubeIdFromUrl, parseFrameMessage } = globalThis.ListenLoop;
  const SITE = new URL(globalThis.LISTENLOOP_CONFIG.siteUrl).origin;
  const YOUTUBE_TABS = "https://www.youtube.com/*";
  /** A selection older than this was meant for an earlier panel. */
  const SELECTION_MAX_AGE_MS = 5 * 60_000;

  const frame = document.getElementById("frame");
  const notice = document.getElementById("notice");
  const noticeText = document.getElementById("notice-text");
  const noticeAction = document.getElementById("notice-action");
  const t = (key) => chrome.i18n.getMessage(key);

  for (const element of document.querySelectorAll("[data-i18n]")) {
    element.textContent = t(element.dataset.i18n);
  }
  document.documentElement.lang = chrome.i18n.getUILanguage();

  let windowId = null;
  /** What the frame was opened for: { kind: "youtube" | "text" | "home" }. */
  let loaded = null;
  /** The text selected for "Practice the selected text". */
  let selection = null;
  /** The tab whose selected text is being practiced (D306), if any. */
  let markedTab = null;
  /** The video the frame's practice plays (from its last check or play). */
  let watched = null;
  /** The tab the last sentence was sent to. */
  let playingTab = null;

  // ---- What to show ----

  function load(target) {
    unwatch();
    loaded = target;
    hideNotice();
    const path =
      target.kind === "youtube"
        ? `/ext/youtube/${target.youtubeId}`
        : target.kind === "text"
          ? "/ext/text"
          : "/ext";
    frame.src = SITE + path;
  }

  async function activeTab() {
    const [tab] = await chrome.tabs.query({ active: true, windowId });
    return tab ?? null;
  }

  const videoOf = (tab) => (tab?.url ? youtubeIdFromUrl(tab.url) : null);

  async function loadForActiveTab() {
    selection = null;
    const id = videoOf(await activeTab());
    load(id ? { kind: "youtube", youtubeId: id } : { kind: "home" });
  }

  async function takeSelection() {
    const { selection: stored } = await chrome.storage.session.get("selection");
    if (
      !stored ||
      stored.windowId !== windowId ||
      Date.now() - stored.at > SELECTION_MAX_AGE_MS
    ) {
      return null;
    }
    await chrome.storage.session.remove("selection");
    if (typeof stored.tabId === "number") markedTab = stored.tabId;
    return { text: stored.text, title: stored.title, url: stored.url };
  }

  // The menu on selected text, while the panel is already open.
  chrome.storage.session.onChanged.addListener(async (changes) => {
    if (!changes.selection?.newValue || windowId === null) return;
    const stored = await takeSelection();
    if (!stored) return;
    selection = stored;
    load({ kind: "text" });
  });

  function showNotice(text, action, onAction) {
    noticeText.textContent = text;
    noticeAction.hidden = !action;
    noticeAction.textContent = action ?? "";
    noticeAction.onclick = onAction ?? null;
    notice.hidden = false;
  }

  function hideNotice() {
    notice.hidden = true;
  }

  /** The learner moved to another tab, or the tab to another video. */
  async function onTabChange() {
    const id = videoOf(await activeTab());
    if (id && loaded?.kind === "home") {
      load({ kind: "youtube", youtubeId: id });
    } else if (
      id &&
      id !== watched &&
      !(loaded?.kind === "youtube" && loaded.youtubeId === id)
    ) {
      showNotice(t("otherVideoNotice"), t("practiceThisVideo"), () =>
        load({ kind: "youtube", youtubeId: id }),
      );
    }
    if (watched) await pushStatus(watched);
  }

  chrome.tabs.onActivated.addListener((info) => {
    if (info.windowId === windowId) void onTabChange();
  });
  chrome.tabs.onUpdated.addListener((_tabId, change, tab) => {
    if (tab.windowId !== windowId) return;
    if (change.url || change.status === "complete") void onTabChange();
  });

  // ---- The YouTube tab ----

  /** The tab in this window showing `youtubeId` (the active one first). */
  async function tabWith(youtubeId) {
    const tabs = await chrome.tabs.query({ windowId, url: YOUTUBE_TABS });
    const showing = tabs.filter((tab) => videoOf(tab) === youtubeId);
    return showing.find((tab) => tab.active) ?? showing[0] ?? null;
  }

  async function statusFor(youtubeId) {
    const tab = await tabWith(youtubeId);
    if (tab) return { status: "ready", tab };
    const tabs = await chrome.tabs.query({ windowId, url: YOUTUBE_TABS });
    return { status: tabs.some(videoOf) ? "otherVideo" : "noTab", tab: null };
  }

  /** Offers to open the practice's video when no tab shows it. */
  function offerVideo(youtubeId) {
    showNotice(t("openVideoNotice"), t("openVideo"), async () => {
      hideNotice();
      const tab = await activeTab();
      const url = `https://www.youtube.com/watch?v=${youtubeId}`;
      // Replace a tab that's only the start page; otherwise a new tab.
      if (tab && videoOf(tab) === null && tab.url?.startsWith(SITE)) {
        await chrome.tabs.update(tab.id, { url });
      } else {
        await chrome.tabs.create({ url, windowId });
      }
    });
  }

  async function pushStatus(youtubeId) {
    const { status } = await statusFor(youtubeId);
    post({
      type: "player:status",
      status,
      youtubeId: status === "ready" ? youtubeId : undefined,
    });
    if (status === "ready") {
      if (loaded?.kind !== "youtube" || loaded.youtubeId === youtubeId) {
        hideNotice();
      }
    } else {
      offerVideo(youtubeId);
    }
  }

  async function play({ request, youtubeId, start, end }) {
    watched = youtubeId;
    const { status, tab } = await statusFor(youtubeId);
    if (!tab) {
      post({ type: "player:failed", request, status });
      offerVideo(youtubeId);
      return;
    }
    playingTab = tab.id;
    let answer = null;
    try {
      answer = await chrome.tabs.sendMessage(tab.id, {
        mark: MARK,
        type: "tab:play",
        request,
        youtubeId,
        start,
        end,
      });
    } catch {
      // The tab was open before the extension was installed or updated:
      // its page has no content script until it's reloaded.
      post({ type: "player:failed", request, status: "noTab" });
      showNotice(t("reloadYouTube"), t("reloadYouTubeAction"), () => {
        hideNotice();
        chrome.tabs.reload(tab.id);
      });
      return;
    }
    if (answer?.ok) {
      post({ type: "player:playing", request });
      return;
    }
    post({
      type: "player:failed",
      request,
      status: answer?.status === "otherVideo" ? "otherVideo" : "ready",
    });
    if (answer?.status === "ad") showNotice(t("adPlaying"));
    else if (answer?.status === "blocked") showNotice(t("playBlocked"));
  }

  async function transcript(youtubeId) {
    const tab = await tabWith(youtubeId);
    let text = null;
    if (tab) {
      const answer = await chrome.tabs
        .sendMessage(tab.id, { mark: MARK, type: "tab:transcript", youtubeId })
        .catch(() => null);
      text = typeof answer?.text === "string" ? answer.text : null;
    }
    post({ type: "transcript", youtubeId, text });
  }

  // ---- The bilingual transcript (D281): the tab's time, a few times a second ----

  /** How often the watched tab's time is read. */
  const WATCH_MS = 250;
  let watchTimer = null;

  function unwatch() {
    if (watchTimer !== null) window.clearInterval(watchTimer);
    watchTimer = null;
  }

  function watch(youtubeId) {
    unwatch();
    watched = youtubeId;
    let busy = false;
    watchTimer = window.setInterval(async () => {
      if (busy) return;
      busy = true;
      try {
        const tab = await tabWith(youtubeId);
        const answer = tab
          ? await chrome.tabs
              .sendMessage(tab.id, { mark: MARK, type: "tab:time" })
              .catch(() => null)
          : null;
        if (
          answer?.youtubeId === youtubeId &&
          typeof answer.time === "number"
        ) {
          post({
            type: "player:time",
            youtubeId,
            time: answer.time,
            playing: answer.playing === true,
          });
        }
      } finally {
        busy = false;
      }
    }, WATCH_MS);
  }

  /**
   * Pause the video (D302): the tab a sentence played in, else the tab
   * showing the practice's video (it may be playing on from the
   * transcript, or by the learner's own play).
   */
  async function stopTab() {
    const tabId =
      playingTab ?? (watched ? ((await tabWith(watched))?.id ?? null) : null);
    if (tabId === null) return;
    await chrome.tabs
      .sendMessage(tabId, { mark: MARK, type: "tab:stop" })
      .catch(() => {});
  }

  // The panel closing: nothing should go on playing for a practice that
  // isn't shown any more.
  window.addEventListener("pagehide", () => {
    void stopTab();
  });

  /** The captions on the video (D300): to the tab that shows it. */
  async function sendCaptions({ youtubeId, lines, size }) {
    const tab = await tabWith(youtubeId);
    if (!tab) return;
    await chrome.tabs
      .sendMessage(tab.id, {
        mark: MARK,
        type: "tab:captions",
        youtubeId,
        lines,
        size,
      })
      .catch(() => {});
  }

  async function seek({ youtubeId, time }) {
    const tab = await tabWith(youtubeId);
    if (!tab) {
      offerVideo(youtubeId);
      return;
    }
    playingTab = tab.id;
    const answer = await chrome.tabs
      .sendMessage(tab.id, { mark: MARK, type: "tab:seek", youtubeId, time })
      .catch(() => null);
    if (answer === null) {
      showNotice(t("reloadYouTube"), t("reloadYouTubeAction"), () => {
        hideNotice();
        chrome.tabs.reload(tab.id);
      });
    } else if (answer.status === "blocked") {
      showNotice(t("playBlocked"));
    }
  }

  // The content script: a sentence ended, or the learner paused it.
  chrome.runtime.onMessage.addListener((message, sender) => {
    if (message?.mark !== MARK || sender.tab?.windowId !== windowId) return;
    if (message.type === "tab:ended") {
      post({ type: "player:ended", request: message.request });
    } else if (message.type === "tab:stopped") {
      post({ type: "player:stopped", request: message.request });
    } else if (message.type === "tab:paused") {
      post({ type: "player:paused", request: message.request });
    } else if (message.type === "tab:resumed") {
      post({ type: "player:resumed", request: message.request });
    }
  });

  // ---- The frame ----

  function post(message) {
    frame.contentWindow?.postMessage({ mark: MARK, ...message }, SITE);
  }

  window.addEventListener("message", (event) => {
    if (event.source !== frame.contentWindow || event.origin !== SITE) return;
    const message = parseFrameMessage(event.data);
    if (!message) return;
    switch (message.type) {
      case "player:check":
        watched = message.youtubeId;
        void pushStatus(message.youtubeId);
        return;
      case "player:play":
        void play(message);
        return;
      case "player:watch":
        watch(message.youtubeId);
        return;
      case "player:unwatch":
        unwatch();
        return;
      case "player:seek":
        void seek(message);
        return;
      case "captions:set":
        void sendCaptions(message);
        return;
      case "player:stop":
        void stopTab();
        return;
      case "transcript:get":
        void transcript(message.youtubeId);
        return;
      case "selection:get":
        post({
          type: "selection",
          text: selection?.text ?? null,
          title: selection?.title ?? null,
          url: selection?.url ?? null,
        });
        return;
      case "open":
        void chrome.tabs.create({ url: SITE + message.path, windowId });
        return;
      case "page:highlight":
        void highlightPage(message.text);
        return;
    }
  });

  // ---- The article's highlighter (D306) ----
  // The page the text was selected on: the context menu's click let the
  // extension into that tab (activeTab) until it goes to another page, so
  // its sentences can be marked as they play. No other page is touched.

  async function highlightPage(text) {
    // Otherwise the tab in front, if the extension may run there (a page
    // it was let into); YouTube has its own captions.
    let tabId = markedTab;
    if (tabId === null) {
      const tab = await activeTab();
      if (!tab || videoOf(tab) || tab.url?.startsWith(SITE)) return;
      tabId = tab.id;
    }
    try {
      // The highlighter once per page, then the sentence (both in the
      // extension's own world on that page).
      const [{ result: ready } = {}] = await chrome.scripting.executeScript({
        target: { tabId },
        func: () => typeof globalThis.markSentence === "function",
      });
      if (!ready) {
        await chrome.scripting.executeScript({
          target: { tabId },
          files: ["src/highlight.js"],
        });
      }
      await chrome.scripting.executeScript({
        target: { tabId },
        func: (sentence) => globalThis.markSentence(sentence),
        args: [text],
      });
    } catch {
      // Not allowed there (another page now), or the tab is gone.
    }
  }

  // ---- The bar ----

  document.getElementById("reload").addEventListener("click", () => {
    void loadForActiveTab();
  });

  // Shadowing needs the microphone. The side panel can't ask for it, so a
  // tab of the extension asks once; the frame then has it too.
  const micButton = document.getElementById("mic");
  micButton.addEventListener("click", () => {
    void chrome.tabs.create({
      url: chrome.runtime.getURL("src/permission.html"),
      windowId,
    });
  });
  navigator.permissions
    ?.query({ name: "microphone" })
    .then((permission) => {
      const update = () => {
        micButton.hidden = permission.state === "granted";
      };
      update();
      permission.onchange = update;
    })
    .catch(() => {});

  void (async () => {
    // ?window=<id>: the panel for another window's tabs (a panel opened
    // as a page, as the end-to-end tests do); its own window otherwise.
    const asked = Number(new URL(location.href).searchParams.get("window"));
    windowId =
      Number.isInteger(asked) && asked > 0
        ? asked
        : (await chrome.windows.getCurrent()).id;
    selection = await takeSelection();
    if (selection) load({ kind: "text" });
    else await loadForActiveTab();
  })();
})();
