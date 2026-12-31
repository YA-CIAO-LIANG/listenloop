import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  chromium,
  expect,
  test,
  type BrowserContext,
  type Page,
} from "@playwright/test";
import { EXTENSION_ID } from "@/lib/extension";

// The extension API, in the extension's worker (`evaluate` runs there).
// eslint-disable-next-line @typescript-eslint/no-explicit-any
declare const chrome: any;

/**
 * The browser extension (D280), loaded for real: its side panel frames the
 * site (CSP frame-ancestors, the account's cookies), plays sentences in
 * the YouTube tab, reads the tab's transcript, and hands over selected
 * text. YouTube and the article are stand-in pages (no network); the side
 * panel is opened as a page in its own window (`?window=` the tabs' one),
 * since tests can't click the toolbar.
 */

const PORT = Number(process.env.E2E_PORT ?? 3200);
const SITE = `http://localhost:${PORT}`;
// Playwright runs from the project's folder.
const EXTENSION = join(process.cwd(), "extension-dist", `localhost-${PORT}`);

// Every test loads the same built extension.
test.describe.configure({ mode: "serial" });

test.beforeAll(() => {
  execFileSync(
    process.execPath,
    ["scripts/extension-build.mts", "--site", SITE],
    { cwd: process.cwd() },
  );
});

let context: BrowserContext;
let profile: string;

test.beforeEach(async () => {
  profile = mkdtempSync(join(tmpdir(), "ll-extension-"));
  context = await chromium.launchPersistentContext(profile, {
    // Headless Chromium that runs extensions (not the headless shell).
    channel: "chromium",
    locale: "zh-TW",
    timezoneId: "Asia/Taipei",
    args: [
      `--disable-extensions-except=${EXTENSION}`,
      `--load-extension=${EXTENSION}`,
      // Silent, and the stand-in video may play without a click.
      "--mute-audio",
      // The extension's own text follows the browser's language
      // (--lang on macOS and Windows; Linux reads LANGUAGE below).
      "--lang=zh-TW",
      "--autoplay-policy=no-user-gesture-required",
    ],
    env: { ...process.env, LANGUAGE: "zh_TW" },
  });
  await context.addCookies([
    { name: "ll-locale", value: "zh-Hant", url: SITE },
  ]);
  // Day 1 dictates (the classic plan) unless a test chooses otherwise.
  await context.addInitScript(() => {
    if (
      location.port &&
      localStorage.getItem("ll-dictation-plan:v1") === null
    ) {
      localStorage.setItem("ll-dictation-plan:v1", "both");
    }
  });
  await context.route("https://www.youtube.com/**", (route) => {
    const url = new URL(route.request().url());
    if (url.pathname === "/fake.wav") {
      // Byte ranges, as a real server answers: without them the browser
      // can't seek (the transcript's taps jump the video).
      const body = silence(30);
      const range = /bytes=(\d+)-(\d*)/.exec(
        route.request().headers().range ?? "",
      );
      if (!range) {
        return route.fulfill({
          contentType: "audio/wav",
          headers: { "Accept-Ranges": "bytes" },
          body,
        });
      }
      const from = Number(range[1]);
      const to = range[2] ? Number(range[2]) : body.length - 1;
      return route.fulfill({
        status: 206,
        contentType: "audio/wav",
        headers: {
          "Accept-Ranges": "bytes",
          "Content-Range": `bytes ${from}-${to}/${body.length}`,
        },
        body: body.subarray(from, to + 1),
      });
    }
    if (url.pathname === "/watch") {
      return route.fulfill({ contentType: "text/html", body: FAKE_WATCH });
    }
    return route.fulfill({ status: 404, body: "" });
  });
  // YouTube's other hosts: nothing loads from the network.
  const youtubeHosts = ["youtube-nocookie.com", "ytimg.com", "googlevideo.com"];
  await context.route(
    (url) =>
      youtubeHosts.some(
        (host) => url.hostname === host || url.hostname.endsWith(`.${host}`),
      ),
    (route) => route.abort(),
  );
  await context.route("https://news.example/**", (route) =>
    route.fulfill({ contentType: "text/html", body: FAKE_ARTICLE }),
  );
});

test.afterEach(async () => {
  await context.close();
  rmSync(profile, { recursive: true, force: true });
});

/** The extension's worker, once it's running. */
async function worker() {
  return (
    context.serviceWorkers().find((w) => w.url().includes(EXTENSION_ID)) ??
    (await context.waitForEvent("serviceworker"))
  );
}

/**
 * Opens the side panel for `tab`'s window, as a page of its own. The
 * extension can't read other sites' tabs (no "tabs" permission), so the
 * window is found from the active tab.
 */
async function openPanel(tab: Page) {
  await tab.bringToFront();
  const sw = await worker();
  const windowId = await sw.evaluate(async () => {
    const [active] = await chrome.tabs.query({ active: true });
    return active.windowId;
  });
  const panelOpened = context.waitForEvent("page");
  await sw.evaluate(async (id) => {
    await chrome.windows.create({
      url: chrome.runtime.getURL(`src/sidepanel.html?window=${id}`),
    });
  }, windowId);
  const panel = await panelOpened;
  const frame = panel.frameLocator("#frame");
  return { panel, frame };
}

/** What the context menu's click stores (background.js rememberSelection). */
async function selectText(text: string) {
  const sw = await worker();
  await sw.evaluate(async (selected) => {
    const [tab] = await chrome.tabs.query({ active: true });
    await chrome.storage.session.set({
      selection: {
        text: selected,
        title: "How Bees Talk",
        url: "https://news.example/story",
        windowId: tab.windowId,
        at: Date.now(),
      },
    });
  }, text);
}

async function signIn(id: string, email: string) {
  const base64url = (value: unknown) =>
    Buffer.from(JSON.stringify(value)).toString("base64url");
  const exp = 4_102_444_800;
  const user = { id, email, aud: "authenticated", role: "authenticated" };
  const token = [
    base64url({ alg: "HS256", typ: "JWT" }),
    base64url({
      sub: id,
      email,
      aud: "authenticated",
      role: "authenticated",
      exp,
      amr: [{ method: "oauth", timestamp: Math.floor(Date.now() / 1000) }],
    }),
    base64url("signature"),
  ].join(".");
  await context.addCookies([
    {
      name: "sb-localhost-auth-token",
      value: `base64-${base64url({
        access_token: token,
        refresh_token: "refresh",
        token_type: "bearer",
        expires_in: 3600,
        expires_at: exp,
        user,
      })}`,
      url: SITE,
      // What @supabase/ssr sets.
      sameSite: "Lax",
    },
  ]);
}

test("a library video: the side panel's practice plays each sentence in the YouTube tab", async () => {
  const youtube = await context.newPage();
  await youtube.goto("https://www.youtube.com/watch?v=9G5hE_tJIpA");
  await expect(youtube.locator("#listenloop-practice-button")).toHaveText(
    // Either locale: the browser's UI language differs between systems.
    /^(用 ListenLoop 練習|Practice with ListenLoop)$/,
  );
  const { frame } = await openPanel(youtube);

  // Its only practice is the library's: its transcript, and the way in.
  await expect(
    frame.getByRole("heading", { level: 1, name: /Black Holes/ }),
  ).toBeVisible();
  await expect(frame.getByRole("heading", { name: "雙語字幕" })).toBeVisible();
  await frame.getByRole("link", { name: /練習這支影片/ }).click();
  await expect(frame.getByText("影片在 YouTube 分頁播放")).toBeVisible();
  // No YouTube player in the panel: the tab is the player.
  await expect(frame.locator("iframe")).toHaveCount(0);

  // Into Day 1 the way a learner goes: the link on the video page.
  await frame.getByRole("link", { name: /開始第 1 天/ }).click();
  await frame
    // The first sentence may already have played by itself (D90).
    .getByRole("button", { name: /^(播放|重播)$/ })
    .first()
    .click();
  // The tab plays the first sentence (0–3.92 s, padded) and pauses.
  await expect
    .poll(() => youtube.evaluate(() => document.querySelector("video")!.paused))
    .toBe(false);
  await expect
    .poll(
      () =>
        youtube.evaluate(() => {
          const video = document.querySelector("video")!;
          return video.paused && video.currentTime > 3.5;
        }),
      { timeout: 10_000 },
    )
    .toBe(true);
  expect(
    await youtube.evaluate(() => document.querySelector("video")!.currentTime),
  ).toBeLessThan(5);
  // The player carrying on by itself right after is undone (D302).
  await youtube.evaluate(() => document.querySelector("video")!.play());
  await expect
    .poll(() => youtube.evaluate(() => document.querySelector("video")!.paused))
    .toBe(true);
  // Neither "the tab shows another video" nor "no YouTube tab".
  await expect(
    frame.getByText(/YouTube 分頁現在不是|找不到 YouTube 分頁/),
  ).toHaveCount(0);

  // The learner pausing in the tab mid-sentence (D305): no error, and
  // playing on there still stops at the sentence's end.
  await frame
    .getByRole("button", { name: /^(播放|重播)$/ })
    .first()
    .click();
  await expect
    .poll(() =>
      youtube.evaluate(() => document.querySelector("video")!.currentTime),
    )
    .toBeGreaterThan(1);
  await youtube.evaluate(() => document.querySelector("video")!.pause());
  await youtube.waitForTimeout(500);
  await expect(
    frame.getByText(/YouTube 分頁現在不是|找不到 YouTube 分頁/),
  ).toHaveCount(0);
  await youtube.evaluate(() => document.querySelector("video")!.play());
  await expect
    .poll(
      () =>
        youtube.evaluate(() => {
          const video = document.querySelector("video")!;
          return video.paused && video.currentTime > 3.5;
        }),
      { timeout: 10_000 },
    )
    .toBe(true);
  expect(
    await youtube.evaluate(() => document.querySelector("video")!.currentTime),
  ).toBeLessThan(5);
});

test("the bilingual transcript follows the YouTube tab, and a tap on a line plays from it", async () => {
  const youtube = await context.newPage();
  await youtube.goto("https://www.youtube.com/watch?v=9G5hE_tJIpA");
  const { frame } = await openPanel(youtube);
  const lines = frame.getByRole("listitem").getByRole("button");
  await expect(lines.first()).toContainText("So, you're looking to find");
  // Both languages, the English marked as English.
  await expect(lines.first()).toContainText("所以，你想找到");

  // The tab plays on its own: the line being said is highlighted.
  await youtube.evaluate(async () => {
    const video = document.querySelector("video")!;
    // A seek before the metadata is in would be dropped.
    if (video.readyState < 1) {
      await new Promise((loaded) =>
        video.addEventListener("loadedmetadata", loaded, { once: true }),
      );
    }
    video.currentTime = 8;
    await video.play();
  });
  await expect(frame.locator('[aria-current="true"]')).toContainText(
    "But, before you get to all the fancy ones",
  );
  // The line being said is explained: its words (D302).
  await expect(frame.getByRole("heading", { name: "單字" })).toBeVisible();
  await expect(frame.getByText("fancy", { exact: true })).toBeVisible();
  // The same line, English and Chinese, on the video itself (D300).
  const onVideo = youtube.locator("#movie_player #listenloop-captions");
  await expect(onVideo).toContainText(
    "But, before you get to all the fancy ones",
  );
  await expect(onVideo.locator("div")).toHaveCount(2);

  // A tap on a line: the tab's video plays from its start.
  await lines.nth(1).click();
  await expect
    .poll(() =>
      youtube.evaluate(() => document.querySelector("video")!.currentTime),
    )
    .toBeGreaterThanOrEqual(3.9);
  await expect(frame.locator('[aria-current="true"]')).toContainText(
    "And there are quite a few of them",
  );

  // The panel's header is the site's (D302), listening only: no writing.
  const nav = frame.getByRole("navigation", { name: "主要導覽" });
  await expect(nav.getByRole("link", { name: "學習進度" })).toBeVisible();
  await expect(nav.getByRole("link", { name: "教材庫" })).toBeVisible();
  await expect(nav.getByText("寫作", { exact: true })).toBeHidden();

  // Chinese can be hidden in the transcript, for listening first.
  await frame.getByRole("button", { name: "只看英文" }).click();
  await expect(lines.first()).not.toContainText("所以，你想找到");

  // The captions on the video, the way the learner picks (D305).
  const pickOnVideo = (label: string) =>
    frame
      .locator("label")
      .filter({ hasText: new RegExp(`^${label}$`) })
      .click();
  await pickOnVideo("只有英文");
  await expect(onVideo.locator("div")).toHaveCount(1);
  await pickOnVideo("只有中文");
  await expect(onVideo.locator("div")).toHaveCount(1);
  await expect(onVideo).not.toContainText("fancy ones");
  // Word glosses: the word's Chinese over it.
  await pickOnVideo("英文＋生字中文");
  await expect(onVideo.locator("ruby", { hasText: "fancy" })).toHaveCount(1);
  await expect(onVideo.locator("rt")).not.toHaveCount(0);
  // Word notes: both lines, then the words explained.
  await pickOnVideo("雙語＋生字卡");
  await expect(onVideo.locator("div")).toHaveCount(3);
  // One card per word: the word, then its Chinese (D312).
  await expect(onVideo.locator("div").nth(2)).toContainText("fancy");
  await expect(onVideo.locator("div").nth(2)).toContainText("花俏的");
  await pickOnVideo("大");
  await expect
    .poll(() => onVideo.evaluate((box) => (box as HTMLElement).style.fontSize))
    .toContain("3.4vw");
  await pickOnVideo("關閉");
  await expect(onVideo.locator("div")).toHaveCount(0);
  await pickOnVideo("雙語");
  await expect(onVideo.locator("div")).toHaveCount(2);

  // Practicing would show the answer: the captions come off the video,
  // and the video playing on from the transcript pauses (D302).
  await youtube.evaluate(() => document.querySelector("video")!.play());
  await frame.getByRole("link", { name: /練習這支影片/ }).click();
  await expect(onVideo.locator("div")).toHaveCount(0);
  await expect
    .poll(() => youtube.evaluate(() => document.querySelector("video")!.paused))
    .toBe(true);
});

test("signed in, an answer in the side panel is saved to the account", async () => {
  // The stand-in Supabase keeps the progress of "e2e-ref-" accounts.
  const learner = `e2e-ref-extension-${Date.now()}`;
  await signIn(learner, `${learner}@example.com`);
  const youtube = await context.newPage();
  await youtube.goto("https://www.youtube.com/watch?v=9G5hE_tJIpA");
  const { frame } = await openPanel(youtube);
  await frame.getByRole("link", { name: /練習這支影片/ }).click();
  await expect(frame.getByText("影片在 YouTube 分頁播放")).toBeVisible();
  // Into Day 1 the way a learner goes: the link on the video page.
  await frame.getByRole("link", { name: /開始第 1 天/ }).click();
  await frame
    // The first sentence may already have played by itself (D90).
    .getByRole("button", { name: /^(播放|重播)$/ })
    .first()
    .click();
  await frame
    .getByLabel("你聽到的句子")
    .fill("So you're looking to find and watch some black holes");
  await frame.getByRole("button", { name: "送出", exact: true }).click();
  await expect(frame.getByText(/這句正確率/)).toBeVisible();
  // The same save as on the website: the answer is in the account's
  // progress (lib/storage/cloud-store.ts), read back from Supabase.
  const mock = `http://localhost:${process.env.MOCK_SUPABASE_PORT ?? 54329}`;
  await expect
    .poll(async () => {
      const response = await fetch(
        `${mock}/rest/v1/progress?user_id=eq.${learner}&select=data`,
        { headers: { authorization: "Bearer e2e-secret-key" } },
      );
      return JSON.stringify(await response.json());
    })
    .toContain("looking to find and watch");
});

test('a video with no practice: its English transcript, and "Show Chinese" makes one', async () => {
  await signIn("e2e-paid", "paid@example.com");
  const youtube = await context.newPage();
  await youtube.goto("https://www.youtube.com/watch?v=ccVideo0001");
  const { frame } = await openPanel(youtube);

  // No practice yet: YouTube's English lines, from the tab, follow it.
  await expect(
    frame.getByRole("button", { name: /0:01.*so how does sleep work\?/ }),
  ).toBeVisible();
  // "Show Chinese" makes a practice: signed in inside the frame (the
  // account's cookies), on the create form, with the tab's video read.
  await frame.getByRole("link", { name: /顯示中文/ }).click();
  await expect(frame.getByText("Open Lecture: How Sleep Works")).toBeVisible();
  await frame
    .getByRole("button", { name: "從 YouTube 分頁讀取字幕記錄" })
    .click();
  await expect(frame.getByLabel("字幕記錄（含時間）")).toHaveValue(
    "0:01\nso how does sleep work?\n0:04\nLet's find out together.",
  );
  await frame.getByRole("button", { name: /斷句並翻譯/ }).click();
  await expect(
    frame.getByText("so how does sleep work?", { exact: true }),
  ).toBeVisible();
});

test("selected text on any page becomes a practice to create, signed in", async () => {
  await signIn("e2e-paid", "paid@example.com");
  const article = await context.newPage();
  await article.goto("https://news.example/story");
  await selectText(
    "Bees talk by dancing.\n\nThe dance shows the way to flowers.",
  );
  const { frame } = await openPanel(article);

  await expect(
    frame.getByText("已帶入你在「How Bees Talk」選取的文字。"),
  ).toBeVisible();
  await expect(frame.getByLabel("英文標題")).toHaveValue("How Bees Talk");
  await expect(frame.getByRole("textbox", { name: "文字內容" })).toHaveValue(
    "Bees talk by dancing.\n\nThe dance shows the way to flowers.",
  );
});

test("signed out, the side panel offers signing in, in a new tab", async () => {
  const article = await context.newPage();
  await article.goto("https://news.example/story");
  await selectText("Hello.");
  const { frame } = await openPanel(article);
  const signIn = frame.getByRole("button", { name: "在新分頁登入" });
  await expect(signIn).toBeVisible();
  // Pressed again if the page wasn't interactive yet (a busy test run).
  let opened: Page | null = null;
  await expect(async () => {
    const login = context.waitForEvent("page", { timeout: 2_000 });
    await signIn.click();
    opened = await login;
  }).toPass({ timeout: 15_000 });
  expect(opened!.url()).toBe(`${SITE}/login?next=%2Fext%2Fsigned-in`);
});

/** A stand-in YouTube watch page: its video and "Show transcript". */
const FAKE_WATCH = `<!doctype html><html><head><title>Fake YouTube</title></head><body>
<div id="movie_player"><video class="html5-main-video" src="/fake.wav" preload="auto" width="320" height="180"></video></div>
<ytd-video-description-transcript-section-renderer><button>Show transcript</button></ytd-video-description-transcript-section-renderer>
<div id="panel"></div>
<script>
document.querySelector("ytd-video-description-transcript-section-renderer button").addEventListener("click", () => {
  document.getElementById("panel").innerHTML = [["0:01", "so how does\\n sleep work?"], ["0:04", "Let's find out together."]]
    .map(([time, text]) => '<ytd-transcript-segment-renderer><div class="segment-timestamp">' + time + '</div><yt-formatted-string class="segment-text">' + text + '</yt-formatted-string></ytd-transcript-segment-renderer>')
    .join("");
});
</script></body></html>`;

const FAKE_ARTICLE = `<!doctype html><html><head><title>How Bees Talk</title></head><body>
<h1>How Bees Talk</h1><p>Bees talk by dancing.</p><p>The dance shows the way to flowers.</p></body></html>`;

/** `seconds` of 8 kHz, 8-bit mono silence as a WAV file. */
function silence(seconds: number): Buffer {
  const rate = 8_000;
  const samples = rate * seconds;
  const header = Buffer.alloc(44);
  header.write("RIFF", 0);
  header.writeUInt32LE(36 + samples, 4);
  header.write("WAVEfmt ", 8);
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20);
  header.writeUInt16LE(1, 22);
  header.writeUInt32LE(rate, 24);
  header.writeUInt32LE(rate, 28);
  header.writeUInt16LE(1, 32);
  header.writeUInt16LE(8, 34);
  header.write("data", 36);
  header.writeUInt32LE(samples, 40);
  return Buffer.concat([header, Buffer.alloc(samples, 128)]);
}
