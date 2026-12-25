// Runs in the YouTube page's own world (D302): the content script asks
// here to pause through YouTube's player, which keeps its own state. A
// bare <video>.pause() is sometimes undone by the player (it resumes
// after buffering), so the sentence would play on past its end.
(function () {
  "use strict";
  document.addEventListener("listenloop:pause", () => {
    const player = document.getElementById("movie_player");
    if (player && typeof player.pauseVideo === "function") {
      player.pauseVideo();
    }
  });
})();
