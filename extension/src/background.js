// The extension's service worker (D280): the toolbar icon and the
// YouTube page's button open the side panel; the context menu on selected
// text opens it with that text.
importScripts("config.js", "shared.js");

const MENU_ID = "practice-selection";

function setUp() {
  chrome.sidePanel
    .setPanelBehavior({ openPanelOnActionClick: true })
    .catch(() => {});
  chrome.contextMenus.removeAll(() => {
    chrome.contextMenus.create({
      id: MENU_ID,
      title: chrome.i18n.getMessage("menuPracticeSelection"),
      contexts: ["selection"],
    });
  });
}

chrome.runtime.onInstalled.addListener(setUp);
chrome.runtime.onStartup.addListener(setUp);

chrome.contextMenus.onClicked.addListener((info, tab) => {
  if (info.menuItemId !== MENU_ID || !tab) return;
  // Opening must happen right away, while the click still counts as the
  // learner's own action; the text follows through storage.
  chrome.sidePanel.open({ windowId: tab.windowId }).catch(() => {});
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
      windowId: tab.windowId,
      at: Date.now(),
    },
  });
}

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message?.mark !== ListenLoop.MARK) return;
  if (message.type === "panel:open" && sender.tab) {
    chrome.sidePanel
      .open({ tabId: sender.tab.id })
      .then(() => sendResponse({ ok: true }))
      .catch(() => sendResponse({ ok: false }));
    return true;
  }
});
