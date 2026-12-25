// The extension's service worker (D280): the toolbar icon and the
// YouTube page's button open the side panel; the context menu on selected
// text opens it with that text.
importScripts("config.js", "shared.js");

const MENU_ID = "practice-selection";

/**
 * Safari has no side panel (D304): the panel opens as a narrow window at
 * the right of the browser window instead, showing that window's tabs
 * (sidepanel.html?window=<id>).
 */
const HAS_SIDE_PANEL = typeof chrome.sidePanel?.open === "function";
const PANEL_WIDTH = 440;

async function openPanelWindow(windowId) {
  const { panels = {} } = await chrome.storage.session.get("panels");
  const open = panels[windowId];
  if (open) {
    try {
      await chrome.windows.update(open, { focused: true });
      return;
    } catch {
      // Closed since: make a new one.
    }
  }
  const browser = await chrome.windows.get(windowId).catch(() => null);
  const height = browser?.height ?? 800;
  const left =
    browser?.left !== undefined && browser?.width !== undefined
      ? Math.max(0, browser.left + browser.width - PANEL_WIDTH)
      : undefined;
  const panel = await chrome.windows.create({
    url: chrome.runtime.getURL(`src/sidepanel.html?window=${windowId}`),
    type: "popup",
    width: PANEL_WIDTH,
    height,
    ...(left !== undefined ? { left, top: browser?.top ?? 0 } : {}),
  });
  await chrome.storage.session.set({
    panels: { ...panels, [windowId]: panel.id },
  });
}

/** The panel for the window `tab` is in: the side panel, or a window. */
function openPanel(tab) {
  if (HAS_SIDE_PANEL) {
    return chrome.sidePanel.open({ tabId: tab.id });
  }
  return openPanelWindow(tab.windowId);
}

if (!HAS_SIDE_PANEL) {
  chrome.action.onClicked.addListener((tab) => {
    void openPanelWindow(tab.windowId).catch(() => {});
  });
}

/**
 * Install and startup can both run this at once: one at a time, so the
 * menu is made once, and a "duplicate id" left over is read here instead
 * of showing as the extension's error (Joe, 2026-12-26).
 */
let settingUp = Promise.resolve();

function setUp() {
  chrome.sidePanel
    ?.setPanelBehavior({ openPanelOnActionClick: true })
    .catch(() => {});
  settingUp = settingUp
    .then(
      () =>
        new Promise((resolve) => {
          chrome.contextMenus.removeAll(() => {
            void chrome.runtime.lastError;
            chrome.contextMenus.create(
              {
                id: MENU_ID,
                title: chrome.i18n.getMessage("menuPracticeSelection"),
                contexts: ["selection"],
              },
              () => {
                void chrome.runtime.lastError;
                resolve();
              },
            );
          });
        }),
    )
    .catch(() => {});
}

chrome.runtime.onInstalled.addListener(setUp);
chrome.runtime.onStartup.addListener(setUp);

chrome.contextMenus.onClicked.addListener((info, tab) => {
  if (info.menuItemId !== MENU_ID || !tab) return;
  // Opening must happen right away, while the click still counts as the
  // learner's own action; the text follows through storage.
  if (HAS_SIDE_PANEL) {
    chrome.sidePanel.open({ windowId: tab.windowId }).catch(() => {});
  } else {
    void openPanelWindow(tab.windowId).catch(() => {});
  }
  void rememberSelection(info, tab);
});

/**
 * The selected text with its paragraphs (the menu's own selectionText
 * runs them together), its page's title and address, for the panel.
 */
async function rememberSelection(info, tab) {
  let text = info.selectionText ?? "";
  try {
    const [result] = await chrome.scripting.executeScript({
      target: { tabId: tab.id, frameIds: [info.frameId ?? 0] },
      func: () => String(globalThis.getSelection?.() ?? ""),
    });
    if (typeof result?.result === "string" && result.result.trim()) {
      text = result.result;
    }
  } catch {
    // Pages scripts can't run on (the Web Store, PDFs): the menu's text.
  }
  await chrome.storage.session.set({
    selection: {
      text: text.slice(0, 20_000),
      title: tab.title ?? null,
      url: tab.url ?? null,
      // The page the text came from, to mark its sentences (D306).
      tabId: tab.id,
      windowId: tab.windowId,
      at: Date.now(),
    },
  });
}

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message?.mark !== ListenLoop.MARK) return;
  if (message.type === "panel:open" && sender.tab) {
    Promise.resolve(openPanel(sender.tab))
      .then(() => sendResponse({ ok: true }))
      .catch(() => sendResponse({ ok: false }));
    return true;
  }
});
