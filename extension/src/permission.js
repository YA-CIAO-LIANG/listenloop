// Asks for the microphone once for the extension (D280): the side panel
// can't show the browser's question itself, and its frame uses what the
// extension was allowed.
(function () {
  "use strict";
  const t = (key) => chrome.i18n.getMessage(key);
  for (const element of document.querySelectorAll("[data-i18n]")) {
    element.textContent = t(element.dataset.i18n);
  }
  document.documentElement.lang = chrome.i18n.getUILanguage();
  const result = document.getElementById("result");
  document.getElementById("allow").addEventListener("click", async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      for (const track of stream.getTracks()) track.stop();
      result.textContent = t("micGranted");
    } catch {
      result.textContent = t("micDenied");
    }
  });
})();
