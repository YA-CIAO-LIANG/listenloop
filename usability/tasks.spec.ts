import AxeBuilder from "@axe-core/playwright";
import { appendFileSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import type { Page } from "@playwright/test";
import mock from "../e2e/mock-supabase/practices.json";
import sintel from "../data/videos/sintel.json";
import {
  misheardWords,
  pickQuizWords,
  quizCandidates,
} from "../lib/vocab-quiz";
import {
  expect,
  setToday,
  signInAsAdmin,
  signInAsAuthor,
  signInAsBuyer,
  signInAsLearner,
  signInAsPaid,
  signInAsStudent,
  signInWithEmail,
  test,
} from "../e2e/fixtures";

/**
 * The AI usability test's tasks (docs/usability-ai-test.md, D170): whole
 * flows, as a guest, a free account, a paid account, and an admin, on
 * two phones and a laptop. Each step takes a screenshot and measures the
 * page, so Claude can review it as the personas in docs/personas.md. A
 * step that can't be done is recorded as a failure of the task, not of
 * the run. The flows follow the E2E tests named in each task.
 */
const ROUND = process.env.USABILITY_ROUND ?? "1";
const PORT = process.env.E2E_PORT ?? "3200";

// Generous: a slow step is a finding, not a crash of the run.
test.setTimeout(240_000);
const OUT = join(process.cwd(), "usability-results", `round-${ROUND}`);

type Measure = {
  overflow: boolean;
  wide: string[];
  smallTargets: string[];
  aboveFoldChars: number;
  aboveFoldText: string;
  h1: string;
  longestParagraph: number;
  avgSentenceChars: number;
  headings: number;
  axe: string[];
};

async function measure(page: Page, phone: boolean): Promise<Measure> {
  const found = await page.evaluate(
    (min) => {
      const visible = (el: Element) => {
        const r = el.getBoundingClientRect();
        const s = getComputedStyle(el);
        return r.width > 0 && r.height > 0 && s.visibility !== "hidden";
      };
      const targets = [
        ...document.querySelectorAll(
          "a[href], button, input:not([type=hidden]), select, textarea, [role=button]",
        ),
      ]
        .filter(visible)
        // The skip link is visually hidden until focused.
        .filter((el) => el.getBoundingClientRect().width > 2)
        // Links inside running text are exempt (WCAG 2.5.8).
        .filter((el) => !(el.tagName === "A" && el.closest("p, li")))
        .flatMap((el) => {
          // A visually hidden radio or checkbox is reached by its label.
          const box = (el.closest("label") ?? el).getBoundingClientRect();
          return box.width < min || box.height < min
            ? [
                `${el.tagName.toLowerCase()} "${(el.textContent || el.getAttribute("aria-label") || "").trim().slice(0, 30)}" ${Math.round(box.width)}×${Math.round(box.height)}`,
              ]
            : [];
        });
      const main = document.querySelector("main");
      const text = (main?.innerText ?? "").trim();
      const paragraphs = [...document.querySelectorAll("main p")].map(
        (p) => (p as HTMLElement).innerText.length,
      );
      const sentences = text
        .split(/[。！？!?\n]|\.\s/)
        .map((s) => s.trim())
        .filter((s) => s.length > 1);
      // What a visitor sees without scrolling (the five-second test).
      const fold: string[] = [];
      const walker = document.createTreeWalker(
        main ?? document.body,
        NodeFilter.SHOW_TEXT,
      );
      while (walker.nextNode()) {
        const node = walker.currentNode;
        const parent = node.parentElement;
        if (!parent || !visible(parent)) continue;
        const top = parent.getBoundingClientRect().top;
        if (top < window.innerHeight && top > -window.innerHeight) {
          const piece = (node.textContent ?? "").trim();
          if (piece) fold.push(piece);
        }
      }
      const above = fold.join(" ");
      // Wider than the device (a phone's page can grow past its screen).
      const limit = Math.min(window.innerWidth, window.screen.width);
      const wide = [...document.querySelectorAll("body *")]
        .filter((el) => el.getBoundingClientRect().right > limit + 1)
        .filter(
          (el) =>
            !el.parentElement ||
            el.parentElement.getBoundingClientRect().right <= limit + 1,
        )
        .slice(0, 5)
        .map(
          (el) =>
            `${el.tagName.toLowerCase()}.${String(el.className).slice(0, 60)} → ${Math.round(el.getBoundingClientRect().right)}`,
        );
      return {
        overflow: document.documentElement.scrollWidth > limit,
        wide,
        smallTargets: targets.slice(0, 10),
        aboveFoldChars: above.replace(/\s/g, "").length,
        aboveFoldText: above.slice(0, 400),
        h1: (document.querySelector("h1")?.textContent ?? "").trim(),
        longestParagraph: Math.max(0, ...paragraphs),
        avgSentenceChars: sentences.length
          ? Math.round(
              sentences.reduce((sum, s) => sum + s.length, 0) /
                sentences.length,
            )
          : 0,
        headings: document.querySelectorAll("main h1, main h2, main h3").length,
      };
    },
    phone ? 44 : 24,
  );
  const axe = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21aa"])
    .exclude("iframe")
    .analyze()
    .then((r) => r.violations.map((v) => v.id))
    .catch(() => []);
  return { ...found, axe };
}

/** One step of a task: do it, then screenshot and measure. */
async function step(
  page: Page,
  task: string,
  name: string,
  action: () => Promise<unknown>,
) {
  const project = test.info().project.name;
  const dir = join(OUT, project);
  mkdirSync(dir, { recursive: true });
  const started = Date.now();
  let error: string | null = null;
  try {
    await action();
    await page.waitForLoadState("networkidle", { timeout: 5_000 });
  } catch (e) {
    const message = (e as Error).message.split("\n")[0];
    if (!/networkidle|waitForLoadState/.test(message)) error = message;
  }
  const file = `${task}--${name}.png`;
  await page
    .screenshot({ path: join(dir, file), fullPage: true })
    .catch(() => {});
  const metrics = await measure(page, project !== "desktop").catch(
    () => ({}) as Partial<Measure>,
  );
  appendFileSync(
    join(OUT, "metrics.jsonl"),
    JSON.stringify({
      project,
      task,
      step: name,
      url: page.url() ? new URL(page.url()).pathname : "",
      ms: Date.now() - started,
      error,
      file: `${project}/${file}`,
      ...metrics,
    }) + "\n",
  );
  return error === null;
}

const official = mock.official;
const ready = mock.ready;
const readyId = `p-${ready.id}`;
const sharedId = `p-${mock.shared.id}`;
const readySentences = ready.practice_sentences.map((s) => s.en);

/** Answers every sentence of a dictation day, as the E2E tests do. */
async function answerAll(page: Page, answers: string[]) {
  const input = page.getByRole("textbox", { name: "你聽到的句子" });
  for (const [i, answer] of answers.entries()) {
    await input.fill(answer);
    await page.getByRole("button", { name: "送出" }).click();
    await page
      .getByRole("button", {
        name: i === answers.length - 1 ? "查看結果" : "下一句",
      })
      .click();
  }
}

/** Clicks or taps, as the device would. */
async function press(page: Page, locator: ReturnType<Page["locator"]>) {
  if (test.info().project.name === "desktop") await locator.click();
  else await locator.tap();
}

/** Closes the first-visit notices (terms, guide) if they're there. */
async function dismissNotices(page: Page) {
  const ok = page.getByRole("button", { name: /^(知道了|略過)$/ });
  for (let n = 0; n < 3 && (await ok.count()) > 0; n++) {
    await ok.first().click();
  }
}

/** A speech recognizer that hears the sentence on the page (or none). */
async function microphone(page: Page) {
  await page.addInitScript(() => {
    const w = window as unknown as Record<string, unknown>;
    if (localStorage.getItem("usability-no-mic") === "1") {
      delete w.SpeechRecognition;
      delete w.webkitSpeechRecognition;
      return;
    }
    class FakeRecognition {
      onresult: ((e: unknown) => void) | null = null;
      onerror: ((e: unknown) => void) | null = null;
      onend: (() => void) | null = null;
      start() {
        setTimeout(() => {
          const said =
            document.querySelector("p[lang=en].text-sentence")?.textContent ??
            "";
          const result = Object.assign([{ transcript: said }], {
            isFinal: true,
          });
          this.onresult?.({ results: [result] });
          this.onend?.();
        }, 300);
      }
      stop() {
        this.onend?.();
      }
      abort() {}
    }
    w.SpeechRecognition = FakeRecognition;
    w.webkitSpeechRecognition = FakeRecognition;
  });
}

const dayDate = (n: number) => `2026-11-0${n}`;
const shadowDone = (n: number) => ({
  done: true,
  date: dayDate(n),
  sentences: readySentences.map(() => ({ done: true, coverage: 1 })),
});
/** mock.ready's progress with days 1 … last done, a day apart. */
function readyProgress(last: number) {
  const days: Record<string, unknown> = {
    1: {
      done: true,
      date: dayDate(1),
      score: 0.5,
      // "station" misheard: one word for the review list.
      answers: ["The nation is on the left.", "Turn right at the bank."],
    },
  };
  for (let n = 2; n <= last; n++) days[n] = shadowDone(n);
  return {
    videoId: readyId,
    week: 1,
    startedAt: dayDate(1),
    days,
    status: "in-progress",
    history: [],
  };
}
const seed = (page: Page, key: string, value: unknown) =>
  page.addInitScript(
    ([k, v]) => {
      if (!localStorage.getItem(k)) localStorage.setItem(k, v);
    },
    [key, JSON.stringify(value)] as const,
  );

/**
 * No sound at all (Joe): --mute-audio doesn't reach the system voice
 * that speechSynthesis uses on macOS, so every utterance is silent.
 */
test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    const synth = window.speechSynthesis;
    if (!synth) return;
    const speak = synth.speak.bind(synth);
    synth.speak = (utterance: SpeechSynthesisUtterance) => {
      utterance.volume = 0;
      speak(utterance);
    };
  });
});

// ---------------------------------------------------------------- guest

test("T1 guest first visit: five seconds, level test, first material (P1 國中生, P5 長輩, P8 高三生)", async ({
  page,
}) => {
  await setToday(page, "2026-11-02");
  await step(page, "t1-first", "1-home", () => page.goto("/"));
  await step(page, "t1-first", "2-notices-closed", () => dismissNotices(page));
  await step(page, "t1-first", "3-level-test-intro", async () => {
    await page
      .getByRole("link", { name: "不確定從哪裡開始？做 2 分鐘程度測驗" })
      .first()
      .click();
    await expect(
      page.getByRole("heading", { level: 1, name: "程度測驗" }),
    ).toBeVisible();
  });
  await step(page, "t1-first", "4-level-test-question", async () => {
    await page.getByRole("button", { name: "開始測驗" }).click();
    await expect(page.getByLabel("你聽到的句子")).toBeVisible();
  });
  await step(page, "t1-first", "5-level-result", async () => {
    const field = page.getByLabel("你聽到的句子");
    // A learner who gets most of it.
    await field.fill("can I see your passport");
    await field.press("Enter");
    await expect(page.getByText("建議的程度")).toBeVisible();
  });
  await step(page, "t1-first", "6-first-material", async () => {
    await page.getByRole("link", { name: "從推薦的第一份開始" }).click();
    await expect(page).toHaveURL(new RegExp(`/videos/p-${official.id}`));
  });
  await step(page, "t1-first", "7-library-at-level", () => page.goto("/"));
});

test("T2 guest in English and at 200% text (P7 英文介面, P5 長輩)", async ({
  page,
  context,
}) => {
  await context.addCookies([
    { name: "ll-locale", value: "en", url: `http://localhost:${PORT}` },
  ]);
  await step(page, "t2-en", "1-home-en", () => page.goto("/"));
  await step(page, "t2-en", "2-official-en", () =>
    page.goto(`/videos/p-${official.id}`),
  );
  await context.addCookies([
    { name: "ll-locale", value: "zh-Hant", url: `http://localhost:${PORT}` },
  ]);
  await page.addInitScript(() => {
    document.addEventListener("DOMContentLoaded", () => {
      document.documentElement.style.fontSize = "200%";
    });
  });
  await step(page, "t2-en", "3-home-200", () => page.goto("/"));
});

// ---------------------------------------------------------------- free

test("T3 free: Day 1 dictation, vocab quiz, handout, listening mode (P2 高中生, P8 高三生, P9 研究生)", async ({
  page,
}) => {
  await signInAsLearner(page);
  await setToday(page, "2026-11-01");
  const answers = sintel.sentences.map((s) =>
    s.i === 2 ? s.en.replace("unprepared", "prepared") : s.en,
  );
  const input = page.getByRole("textbox", { name: "你聽到的句子" });
  await step(page, "t3-day1", "1-open", () =>
    page.goto("/videos/sintel/day/1"),
  );
  await step(page, "t3-day1", "2-first-answer", async () => {
    await dismissNotices(page);
    // The first sentence with the last word missed.
    await input.fill(answers[0].split(" ").slice(0, -1).join(" "));
    await page.getByRole("button", { name: "送出" }).click();
    await expect(page.getByText(/這句正確率/)).toBeVisible();
  });
  await step(page, "t3-day1", "3-result", async () => {
    await page.getByRole("button", { name: "下一句" }).click();
    await answerAll(page, answers.slice(1));
    await expect(page.getByText("單字測驗（約 3 分鐘）")).toBeVisible();
  });
  const words = pickQuizWords(
    quizCandidates(sintel),
    misheardWords(sintel.sentences, answers),
  );
  await step(page, "t3-day1", "4-quiz-spell", async () => {
    await page.getByRole("link", { name: /開始測驗/ }).click();
    await page.getByLabel("你聽到的單字").fill(words[0].word);
    await page.getByRole("button", { name: "送出" }).click();
    await expect(page.getByText("拼對了！")).toBeVisible();
  });
  await step(page, "t3-day1", "5-quiz-meaning", async () => {
    await page.getByRole("button", { name: /下一關/ }).click();
    const choices = page.getByRole("group", { name: /這個字的中文意思/ });
    await choices.getByLabel(words[0].zh, { exact: true }).check();
    await page.getByRole("button", { name: "送出" }).click();
  });
  await step(page, "t3-day1", "6-quiz-result", async () => {
    for (const [i, word] of words.entries()) {
      if (i === 0) {
        await page
          .getByRole("button", {
            name: words.length === 1 ? "看結果" : "下一個單字",
          })
          .click();
        continue;
      }
      await page.getByLabel("你聽到的單字").fill(word.word);
      await page.getByRole("button", { name: "送出" }).click();
      await page.getByRole("button", { name: /下一關/ }).click();
      await page
        .getByRole("group", { name: /這個字的中文意思/ })
        .getByLabel(word.zh, { exact: true })
        .check();
      await page.getByRole("button", { name: "送出" }).click();
      await page
        .getByRole("button", {
          name: i === words.length - 1 ? "看結果" : "下一個單字",
        })
        .click();
    }
    await expect(page.getByRole("heading", { name: "測驗結果" })).toBeVisible();
  });
  await step(page, "t3-day1", "7-handout", () =>
    page.goto("/videos/sintel/handout"),
  );
  await step(page, "t3-day1", "8-listen-mode", async () => {
    await page.goto("/videos/sintel/listen");
    await page.getByText("盲聽", { exact: true }).click();
  });
});

test("T4 free: Days 2–6 shadowing, hands-free and 'I said it' (P2 高中生, P1 國中生, P6 無障礙)", async ({
  page,
}) => {
  await signInAsAuthor(page);
  await microphone(page);
  await seed(page, `ll-progress:v1:${readyId}`, readyProgress(1));

  // Day 2: hands-free with a microphone that hears the sentence.
  await setToday(page, dayDate(2));
  await step(page, "t4-shadow", "1-day2-open", () =>
    page.goto(`/videos/${readyId}/day/2`),
  );
  await step(page, "t4-shadow", "2-day2-hands-free", async () => {
    await dismissNotices(page);
    await press(page, page.getByRole("button", { name: "開始練習" }));
    await expect(page.getByText("今天的跟讀完成了！")).toBeVisible({
      timeout: 30_000,
    });
  });

  // Days 3–6 without a microphone: "I said it".
  await page.evaluate(() => {
    localStorage.setItem("usability-no-mic", "1");
    localStorage.setItem("ll-hands-free:v1", "off");
  });
  for (let n = 3; n <= 6; n++) {
    await setToday(page, dayDate(n));
    const ok = await step(
      page,
      "t4-shadow",
      `${n}-day${n}-said-it`,
      async () => {
        await page.goto(`/videos/${readyId}/day/${n}`);
        // A day already finished on an earlier attempt is a retry.
        await expect(
          page.getByRole("heading", { name: new RegExp(`第 ${n} 天：跟讀`) }),
        ).toBeVisible();
        for (const [i] of readySentences.entries()) {
          await expect(
            page.getByText(`第 ${i + 1} / ${readySentences.length} 句`),
          ).toBeVisible();
          if (n === 3 && i === 0) {
            // The view before tapping, once.
            await page.screenshot({
              path: join(
                OUT,
                test.info().project.name,
                "t4-shadow--3a-no-mic.png",
              ),
              fullPage: true,
            });
          }
          await press(page, page.getByRole("button", { name: "我念完了" }));
        }
        await expect(page.getByText("今天的跟讀完成了！")).toBeVisible();
      },
    );
    if (!ok) break;
  }
  await step(page, "t4-shadow", "7-home-after-day6", () => page.goto("/"));
});

test("T5 free: Day 7, share card, survey (P2 高中生, P8 高三生)", async ({
  page,
}) => {
  await signInAsAuthor(page);
  await seed(page, `ll-progress:v1:${readyId}`, readyProgress(6));
  await setToday(page, dayDate(7));
  await step(page, "t5-day7", "1-open", () =>
    page.goto(`/videos/${readyId}/day/7`),
  );
  await step(page, "t5-day7", "2-result", async () => {
    await dismissNotices(page);
    await answerAll(page, readySentences);
    await expect(page.getByText("第 1 週結果")).toBeVisible();
  });
  await step(page, "t5-day7", "3-share-card", async () => {
    const card = page.getByRole("heading", { name: "進步分享卡" });
    await card.scrollIntoViewIfNeeded();
    await expect(
      page.getByRole("img", { name: /進步分享卡：第 1 天/ }),
    ).toBeVisible();
  });
  // The Day 7 satisfaction survey (D164).
  const survey = page.getByRole("region", {
    name: "花 10 秒告訴我們這週的感覺",
  });
  await step(page, "t5-day7", "4-survey", async () => {
    await survey.scrollIntoViewIfNeeded();
    await press(page, survey.getByText("9", { exact: true }));
    await survey
      .getByLabel("最想改進或最喜歡的一件事（選填）")
      .fill("第 7 天看到進步很有成就感");
  });
  await step(page, "t5-day7", "5-survey-sent", async () => {
    await survey.getByRole("button", { name: "送出" }).click();
    await expect(
      page.getByText("謝謝你的回饋！我們每一則都會看。"),
    ).toBeVisible();
  });
});

test("T6 free: misheard words, my quota, my folders (P3 留學生, P9 研究生, P4 上班族)", async ({
  page,
}) => {
  await signInAsAuthor(page);
  await seed(page, `ll-progress:v1:${readyId}`, readyProgress(1));
  await setToday(page, dayDate(2));
  await step(page, "t6-mine", "1-home-today", () => page.goto("/"));
  await step(page, "t6-mine", "2-review", async () => {
    await page.goto("/review");
    await page.getByLabel("空格裡是哪個字？").fill("station");
    await page.getByLabel("空格裡是哪個字？").press("Enter");
    await expect(page.getByText("答對了")).toBeVisible();
  });
  await step(page, "t6-mine", "3-account", () => page.goto("/account"));
  await step(page, "t6-mine", "4-my-quota", async () => {
    await page.getByRole("link", { name: "查看我的額度 →" }).click();
    await expect(
      page.getByRole("heading", { name: "我的額度", level: 1 }),
    ).toBeVisible();
  });
  await step(page, "t6-mine", "5-materials", () => page.goto("/materials"));
  await step(page, "t6-mine", "6-new-folder", async () => {
    await page.getByRole("button", { name: "新增資料夾" }).click();
    await page
      .getByLabel("資料夾名稱")
      .fill(`英文課 ${test.info().project.name}`);
    await page.getByRole("button", { name: "建立", exact: true }).click();
    await page
      .getByRole("article")
      .filter({ hasText: ready.title })
      .getByLabel("移動到")
      .selectOption({ label: `英文課 ${test.info().project.name}` });
    await expect(
      page.getByRole("link", {
        name: new RegExp(`英文課 ${test.info().project.name}`),
      }),
    ).toContainText("1 份");
  });
  // Clean up for the next device: deleting the folder puts it back.
  await page
    .getByRole("link", {
      name: new RegExp(`英文課 ${test.info().project.name}`),
    })
    .click();
  await page.getByRole("button", { name: "刪除資料夾" }).click();
  await page
    .getByRole("alertdialog")
    .getByRole("button", { name: "刪除資料夾" })
    .click();
  await expect(page).toHaveURL(/\/materials$/);
});

test("T7 free: create a material in this week's 2 minutes, revise it (P3 留學生, P8 高三生, P10 老師)", async ({
  page,
}) => {
  await signInAsLearner(page);
  await step(page, "t7-create", "1-open", () => page.goto("/materials/new"));
  await step(page, "t7-create", "2-paste", async () => {
    await dismissNotices(page);
    await page
      .getByLabel("文字內容")
      .fill(
        "I missed the bus this morning. So I walked to school in the rain. My teacher smiled and gave me a towel.",
      );
  });
  await step(page, "t7-create", "3-split-translate", async () => {
    await page.getByRole("button", { name: "斷句並翻譯" }).click();
    await expect(page.getByLabel("第 1 句英文")).toBeVisible({
      timeout: 20_000,
    });
  });
  await step(page, "t7-create", "4-revise-preview", async () => {
    await page.getByLabel("修改指令").fill("改成恐怖風");
    await page.getByRole("button", { name: "修改", exact: true }).click();
    await expect(page.getByText("預覽修改")).toBeVisible();
  });
  await step(page, "t7-create", "5-revise-applied", async () => {
    await page.getByRole("button", { name: "套用" }).click();
    await expect(page.getByText(/已套用/)).toBeVisible();
    await expect(page.getByRole("button", { name: "建立練習" })).toBeEnabled();
  });
});

// ---------------------------------------------------------------- paid

test("T8 paid: create from an uploaded recording (P3 留學生, P9 研究生)", async ({
  page,
}) => {
  await signInAsPaid(page);
  await step(page, "t8-upload", "1-open", async () => {
    await page.goto("/materials/new");
    await dismissNotices(page);
    await page.getByText("上傳音檔").click();
  });
  await step(page, "t8-upload", "2-transcribed", async () => {
    await page
      .getByLabel("選擇 MP3 或 MP4 檔案")
      .setInputFiles("tests/fixtures/ai/azure-speech/us-female.mp3");
    await page.getByRole("button", { name: /讀取並轉成文字/ }).click();
    await expect(page.getByLabel("第 1 句英文")).not.toHaveValue("", {
      timeout: 30_000,
    });
  });
  await step(page, "t8-upload", "3-translated", async () => {
    await page.getByRole("button", { name: "翻譯" }).click();
    await expect(page.getByLabel("第 1 句中文")).not.toHaveValue("");
    await expect(page.getByRole("button", { name: "建立練習" })).toBeEnabled();
  });
});

// --------------------------------------------- public, pricing, upgrade

test("T9 free: public material preview, upgrade, pricing, fake door (P10 老師, P4 上班族, P1 國中生)", async ({
  page,
}) => {
  // A free account of its own per device: the waiting list remembers.
  await signInAsBuyer(page, `usability-free-${test.info().project.name}`);
  await step(page, "t9-upgrade", "1-explore", () => page.goto("/explore"));
  await step(page, "t9-upgrade", "2-preview", async () => {
    await page.goto(`/videos/${sharedId}`);
    await expect(page.getByText("公開教材預覽")).toBeVisible();
  });
  await step(page, "t9-upgrade", "3-pricing", async () => {
    await page.getByRole("link", { name: "升級即可練習這份教材" }).click();
    await expect(page).toHaveURL(/\/pricing/);
  });
  await step(page, "t9-upgrade", "4-fake-door", async () => {
    const plus = page.getByRole("listitem").filter({ hasText: "訂閱 Plus" });
    await press(page, plus.getByRole("button", { name: "訂閱 Plus" }));
    await expect(page.getByRole("dialog")).toBeVisible();
  });
  await step(page, "t9-upgrade", "5-joined", async () => {
    await page
      .getByRole("dialog")
      .getByRole("button", { name: "加入名單" })
      .click();
    await expect(
      page.getByRole("dialog").getByText("已加入名單"),
    ).toBeVisible();
  });
});

// ------------------------------------------- appearance and accounts

test("T10 paid: theme, background, sign out, switch account (P5 長輩, P7 英文介面)", async ({
  page,
}) => {
  await signInAsPaid(page);
  await step(page, "t10-switch", "1-account", () => page.goto("/account"));
  await step(page, "t10-switch", "2-background", async () => {
    await page
      .getByRole("region", { name: "背景主題" })
      .getByRole("radio", { name: /暖灰/ })
      .check();
    await expect(page.locator("html")).toHaveAttribute("data-bg", "warm-gray");
  });
  await step(page, "t10-switch", "3-dark", async () => {
    await page
      .getByRole("group", { name: "外觀" })
      .filter({ visible: true })
      .first()
      .getByText("深色", { exact: true })
      .click();
    await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  });
  await step(page, "t10-switch", "4-signed-out", async () => {
    await page.goto("/");
    await page.getByRole("button", { name: "帳號" }).click();
    await page.getByRole("button", { name: "登出" }).click();
    await expect(
      page.getByRole("link", { name: "登入" }).first(),
    ).toBeVisible();
  });
  await step(page, "t10-switch", "5-other-account", async () => {
    await signInAsLearner(page);
    await page.goto("/");
    await expect(page.locator("html")).not.toHaveAttribute("data-bg", /.+/);
  });
});

// ---------------------------------------------------------- time zones

for (const zone of ["Asia/Taipei", "America/Los_Angeles"] as const) {
  test.describe(zone, () => {
    test.use({ timezoneId: zone });
    test(`T11 dates in ${zone} (P9 在美國的研究生)`, async ({ page }) => {
      const tag = zone === "Asia/Taipei" ? "tw" : "us";
      // 02:00 UTC on Nov 12: Nov 12 in Taiwan, still Nov 11 in California.
      await page.clock.setFixedTime(new Date("2026-11-12T02:00:00Z"));
      await signInAsAuthor(page);
      await seed(page, "ll-progress:v1:sintel", {
        videoId: "sintel",
        week: 1,
        startedAt: "2026-11-11",
        days: {
          "1": { done: true, date: "2026-11-11", score: 0.8, answers: [] },
        },
        status: "in-progress",
        history: [],
      });
      await step(page, `t11-${tag}`, "1-home", () => page.goto("/"));
      await step(page, `t11-${tag}`, "2-day2", () =>
        page.goto("/videos/sintel/day/2"),
      );
      await step(page, `t11-${tag}`, "3-progress", () =>
        page.goto("/practices"),
      );
    });
  });
}

// --------------------------------------------------------------- admin

test("T12 admin: dashboard, usage, creating without limits (管理員 Joe)", async ({
  page,
}) => {
  await signInAsAdmin(page);
  await step(page, "t12-admin", "1-admin", () => page.goto("/admin"));
  await step(page, "t12-admin", "2-usage", () => page.goto("/admin/usage"));
  await step(page, "t12-admin", "3-reports", () => page.goto("/admin/reports"));
  await step(page, "t12-admin", "4-create", async () => {
    await page.goto("/materials/new");
    await expect(page.getByTestId("week-allowance")).toHaveCount(0);
  });
});

// ------------------------------------------- 2026-11-14 additions (D179)

/** A fresh account per device, so a step that changes it can't collide. */
const runId = () =>
  `${test.info().project.name}-${Math.random().toString(36).slice(2, 7)}`;

test("T13 student plan: verified by a school account, price, waiting list (P8 高三生, P3 留學生)", async ({
  page,
}) => {
  await step(page, "t13-student", "1-pricing-guest", () =>
    page.goto("/pricing"),
  );
  await signInAsStudent(page);
  await step(page, "t13-student", "2-pricing-verified", async () => {
    await page.goto("/pricing");
    await expect(page.getByTestId("student-status")).toContainText(
      "已認證學生身分",
    );
  });
  await step(page, "t13-student", "3-offer", async () => {
    await page
      .getByRole("listitem")
      .filter({ hasText: "訂閱 學生・聽寫全方位" })
      .getByRole("button", { name: "訂閱 學生・聽寫全方位" })
      .click();
    await expect(page.getByRole("dialog")).toBeVisible();
  });
  await step(page, "t13-student", "4-classes", () =>
    page.goto("/pricing/classroom"),
  );
});

test("T14 class: a teacher makes a class, a student joins, an assignment, progress (P10 老師, P1 國中生, P2 高中生)", async ({
  page,
  browser,
}) => {
  const id = runId();
  const teacher = `e2e-class-teacher-${id}`;
  const student = `e2e-class-student-${id}`;
  await signInWithEmail(page, teacher, `${teacher}@example.com`);
  await step(page, "t14-class", "1-teacher-classes", () =>
    page.goto("/classroom"),
  );
  await step(page, "t14-class", "2-create-class", async () => {
    await page.getByLabel("建立新班級").fill("三年二班 英聽");
    await page.getByRole("button", { name: "建立", exact: true }).click();
    await expect(page.getByText("三年二班 英聽").first()).toBeVisible();
  });
  await step(page, "t14-class", "3-class-page", async () => {
    await page
      .getByRole("link", { name: /三年二班 英聽/ })
      .first()
      .click();
    await expect(page.getByText("請學生輸入邀請碼")).toBeVisible();
  });
  const code =
    (await page
      .locator("main")
      .innerText()
      .then((text) => /\b([A-HJ-NP-Z2-9]{8})\b/.exec(text)?.[1])) ?? "";
  const classUrl = page.url();
  await step(page, "t14-class", "4-assign", async () => {
    await page.getByLabel("教材").selectOption({ index: 0 });
    await page.getByRole("button", { name: "指派", exact: true }).click();
    await expect(page.getByText("還沒有作業。")).toHaveCount(0);
  });

  // The student joins with the code, on their own device.
  const other = await browser.newContext({
    ...test.info().project.use,
    locale: "zh-TW",
  });
  await other.addCookies([
    {
      name: "ll-locale",
      value: "zh-Hant",
      url: `http://localhost:${PORT}`,
    },
  ]);
  const kid = await other.newPage();
  await signInWithEmail(kid, student, `${student}@example.com`);
  await step(kid, "t14-class", "5-student-join", async () => {
    await kid.goto("/classroom");
    await kid.getByLabel("邀請碼（8 碼）").fill(code);
    await kid.getByLabel("在班上的稱呼").fill("01 王小明");
    await kid.getByText("我未滿 18 歲，已經取得家長或法定代理人同意").click();
    await kid.getByRole("button", { name: "加入", exact: true }).click();
    await expect(kid.getByText("三年二班 英聽").first()).toBeVisible();
  });
  // Joining opens the class page.
  await step(kid, "t14-class", "6-student-class", async () => {
    await expect(kid.getByRole("heading", { name: "作業" })).toBeVisible();
    await expect(kid.getByText("還沒有作業。")).toHaveCount(0);
  });
  await step(kid, "t14-class", "7-student-assignment", async () => {
    await kid
      .locator("main")
      .getByRole("link", { name: /Sintel/ })
      .first()
      .click();
    await expect(kid).toHaveURL(/\/videos\//);
  });
  await other.close();

  await step(page, "t14-class", "8-teacher-progress", async () => {
    await page.goto(classUrl);
    await expect(page.getByText("01 王小明").first()).toBeVisible();
  });
});

test("T15 retention: Monday's weekly report, the streak freeze, all done today (P2 高中生, P4 上班族, P5 長輩)", async ({
  page,
}) => {
  // 2026-11-23 is a Monday; last week 11-16 to 11-22, 11-21 missed.
  await setToday(page, "2026-11-23");
  const time = (s: number) => ({ phone: { sintel: s } });
  await seed(page, "ll-activity:v1", {
    days: Object.fromEntries(
      [
        "2026-11-16",
        "2026-11-17",
        "2026-11-18",
        "2026-11-19",
        "2026-11-20",
        "2026-11-22",
      ].map((d) => [d, { official: false, retries: [], time: time(600) }]),
    ),
    review: {
      dragon: {
        en: "The dragon flew away.",
        zh: "龍飛走了。",
        videoId: "sintel",
        i: 0,
        stage: 0,
        due: "2026-11-19",
        at: "2026-11-18T02:00:00.000Z",
      },
    },
  });
  await signInAsAuthor(page);
  await step(page, "t15-retention", "1-home-monday", async () => {
    await page.goto("/");
    await expect(
      page.getByRole("region", { name: "上週學習報告" }),
    ).toBeVisible();
  });
  await step(page, "t15-retention", "2-dismiss", async () => {
    await page
      .getByRole("region", { name: "上週學習報告" })
      .getByRole("button", { name: "知道了" })
      .click();
  });
  await step(page, "t15-retention", "3-stats", () => page.goto("/stats"));
});

test("T16 referral: my invite link, a friend opens it (P1 國中生, P2 高中生, P3 留學生)", async ({
  page,
}) => {
  const host = `e2e-ref-host-${runId()}`;
  await signInWithEmail(page, host, `${host}@example.com`);
  await step(page, "t16-referral", "1-my-quota", async () => {
    await page.goto("/account/usage");
    await expect(page.getByRole("heading", { name: "邀請朋友" })).toBeVisible();
  });
  const link = (await page.getByTestId("referral-link").textContent()) ?? "";
  const code = /\/r\/([A-Z0-9]{8})$/.exec(link)?.[1] ?? "XXXXXXXX";
  await page.context().clearCookies();
  await page
    .context()
    .addCookies([
      { name: "ll-locale", value: "zh-Hant", url: `http://localhost:${PORT}` },
    ]);
  await step(page, "t16-referral", "2-friend-opens", async () => {
    await page.goto(`/r/${code}`);
    await expect(page.getByText(/朋友邀請你一起練英文聽力/)).toBeVisible();
  });
});

test("T17 emergency switches: read-only and maintenance, as a learner sees them (管理員 Joe, P2 高中生)", async ({
  page,
  browser,
}) => {
  await signInAsAdmin(page);
  await step(page, "t17-ops", "1-admin-ops", () => page.goto("/admin/ops"));
  const learner = await browser.newContext({
    ...test.info().project.use,
    locale: "zh-TW",
  });
  await learner.addCookies([
    { name: "ll-locale", value: "zh-Hant", url: `http://localhost:${PORT}` },
  ]);
  const kid = await learner.newPage();
  await signInAsAuthor(kid);
  const toggle = async (group: string, value: "開啟" | "關閉") => {
    await page.goto("/admin/ops");
    await page.getByRole("group", { name: group }).getByText(value).click();
    await page.getByRole("button", { name: "儲存開關" }).click();
    await page.getByRole("button", { name: "確定變更" }).click();
    await expect(page.getByRole("status")).toContainText("已儲存");
  };
  try {
    await step(page, "t17-ops", "2-read-only-on", () =>
      toggle("唯讀模式", "開啟"),
    );
    await step(kid, "t17-ops", "3-learner-create-read-only", () =>
      kid.goto("/materials/new"),
    );
    await toggle("唯讀模式", "關閉");
    await step(page, "t17-ops", "4-maintenance-on", () =>
      toggle("維護模式", "開啟"),
    );
    await step(kid, "t17-ops", "5-learner-maintenance", () => kid.goto("/"));
    await step(kid, "t17-ops", "6-status", () => kid.goto("/status"));
  } finally {
    // Back to normal for everything after this.
    await fetch(
      `http://localhost:${process.env.MOCK_SUPABASE_PORT ?? 54329}/__reset-ops`,
      { method: "POST" },
    ).catch(() => {});
    await learner.close();
  }
});

test("T18 paid and free: pricing as each sees it, Plus most popular, class tiers (P4 上班族, P5 長輩, P10 老師)", async ({
  page,
}) => {
  await signInAsPaid(page);
  await step(page, "t18-pricing", "1-paid-pricing", () =>
    page.goto("/pricing"),
  );
  await signInAsLearner(page);
  await step(page, "t18-pricing", "2-free-pricing-monthly", async () => {
    await page.goto("/pricing");
    await page.getByText("月繳", { exact: true }).click();
  });
  await step(page, "t18-pricing", "3-refund", () => page.goto("/refund"));
  await step(page, "t18-pricing", "4-terms", () => page.goto("/terms"));
});

test("T19 price experiments are paused: the admin sees why, visitors see the code's prices (管理員 Joe, P4 上班族, D210)", async ({
  page,
}) => {
  await signInAsAdmin(page);
  await step(page, "t19-price-test", "1-admin-page", () =>
    page.goto("/admin/price-experiments"),
  );
  await step(page, "t19-price-test", "2-paused", async () => {
    await expect(
      page.getByRole("status").filter({ hasText: "價格實驗已暫停" }),
    ).toBeVisible();
  });
  await step(page, "t19-price-test", "3-pricing", () => page.goto("/pricing"));
});

test("T20 price survey: after 30 s on the pricing page, answer or skip, and the admin's curves (P4 上班族, P2 高中生, 管理員 Joe)", async ({
  page,
  browser,
}) => {
  const guest = await browser.newContext({
    ...test.info().project.use,
    locale: "zh-TW",
  });
  try {
    const visitor = await guest.newPage();
    await visitor.clock.install();
    await visitor.goto("/pricing");
    const survey = visitor.getByRole("region", { name: /值多少錢/ });
    await step(visitor, "t20-price-survey", "1-survey-shows", async () => {
      await visitor.clock.runFor(31_000);
      await expect(survey).toBeVisible();
    });
    await step(visitor, "t20-price-survey", "2-out-of-order", async () => {
      await survey.getByLabel(/太貴，根本不考慮/).fill("100");
      await survey.getByLabel(/有點貴/).fill("200");
      await survey.getByLabel(/很划算/).fill("90");
      await survey.getByLabel(/懷疑品質/).fill("30");
      await survey.getByRole("button", { name: "送出" }).click();
    });
    await step(visitor, "t20-price-survey", "3-answered", async () => {
      await survey.getByLabel(/太貴，根本不考慮/).fill("400");
      await survey.getByRole("button", { name: "送出" }).click();
      await expect(visitor.getByText("謝謝你！")).toBeVisible();
    });
  } finally {
    await guest.close();
  }
  // A learner who doesn't want to answer.
  await signInAsLearner(page);
  await page.clock.install();
  await page.goto("/pricing");
  const survey = page.getByRole("region", { name: /值多少錢/ });
  await step(page, "t20-price-survey", "4-learner-survey", async () => {
    await page.clock.runFor(31_000);
    await expect(survey).toBeVisible();
  });
  await step(page, "t20-price-survey", "5-learner-skip", async () => {
    await survey.getByRole("button", { name: /略過|不用了|跳過/ }).click();
    await expect(survey).toHaveCount(0);
  });
  await signInAsAdmin(page);
  await step(page, "t20-price-survey", "6-admin-curves", () =>
    page.goto("/admin/price-experiments#survey"),
  );
});

// ------------------------------------------------------------- writing

/** A middle-level essay with mistakes the fake reviewer finds (D187). */
const WEAK_ESSAY =
  "Nowadays many people think online learning is better. On the other hand he go to school every day and learn with friends. i think both have good points. Students can save time at home. But they may feel lonely and lose focus in a apple class.";

/** Writes, sends, and lands on the result (AI feedback or self-scoring). */
async function writeDayOne(page: Page, task: string, guest: boolean) {
  // The paid stand-in account is shared by the three devices: after the
  // first, Day 1 is already done, so its result is shown instead.
  const start = page.getByRole("link", { name: "開始第 1 天" });
  const fresh = (await start.count()) > 0;
  await step(page, task, "3-day1-writing", async () => {
    if (!fresh) {
      await page.goto(`${new URL(page.url()).pathname}/day/1`);
      return;
    }
    await start.click();
    await page.getByRole("textbox", { name: "你的文章" }).fill(WEAK_ESSAY);
  });
  await step(page, task, "4-day1-result", async () => {
    if (!fresh) return;
    if (guest) {
      await page.getByRole("button", { name: "送出並自己評分" }).click();
      await page.getByRole("checkbox", { name: "連貫與轉折" }).check();
      await page.getByRole("button", { name: "完成評分" }).click();
      await expect(
        page.getByRole("heading", { name: "你的自評分數" }),
      ).toBeVisible();
    } else {
      await page.getByRole("button", { name: "送出，取得 AI 回饋" }).click();
      await expect(
        page.getByRole("heading", { name: "整體分數" }),
      ).toBeVisible();
    }
  });
}

test("T21 paid: IELTS Task 2 — find it, write Day 1, AI feedback, the model, Day 2 drills (P11 IELTS 大學生)", async ({
  page,
}) => {
  await signInAsPaid(page);
  await setToday(page, "2026-11-16");
  await step(page, "t21-ielts", "1-writing-home", async () => {
    await page.goto("/writing");
    await dismissNotices(page);
    await page
      .getByRole("group", { name: "題目類型" })
      .getByRole("button", { name: "考試英文" })
      .click();
  });
  await step(page, "t21-ielts", "2-prompt", () =>
    page.getByRole("link", { name: /Repair or Replace/i }).click(),
  );
  await writeDayOne(page, "t21-ielts", false);
  // The model is folded under "看範文" since D218.
  await step(page, "t21-ielts", "5-model", async () => {
    await page.getByText("看範文").click();
    await page.getByText("看範文").scrollIntoViewIfNeeded();
  });
  await setToday(page, "2026-11-17");
  await step(page, "t21-ielts", "6-day2-drills", () =>
    page.goto("/writing/ielts-task2-repair-or-replace/day/2"),
  );
  await step(page, "t21-ielts", "7-usage", () => page.goto("/account/usage"));
});

test("T22 free: an email to a professor — Day 1 with feedback, then the notebook (P12 留學生寫 Email)", async ({
  page,
}) => {
  const device = test.info().project.name;
  await signInWithEmail(
    page,
    `ux-writer-${device}`,
    `ux-writer-${device}@example.com`,
  );
  await setToday(page, "2026-11-16");
  await step(page, "t22-email", "1-writing-home", async () => {
    await page.goto("/writing");
    await dismissNotices(page);
    await page
      .getByRole("group", { name: "題目類型" })
      .getByRole("button", { name: "留學生活" })
      .click();
  });
  await step(page, "t22-email", "2-prompt", () =>
    page.getByRole("link", { name: /Office Hours/i }).click(),
  );
  await writeDayOne(page, "t22-email", false);
  await setToday(page, "2026-11-17");
  await step(page, "t22-email", "5-home-tasks", () => page.goto("/"));
  await step(page, "t22-email", "6-notebook", () =>
    page.goto("/writing/notebook"),
  );
  await step(page, "t22-email", "7-pricing-writing", () =>
    page.goto("/pricing"),
  );
});

test("T23 guest: a GSAT composition on a phone — self-score, the week, minutes filter (P13 學測作文高三生)", async ({
  page,
}) => {
  await setToday(page, "2026-11-16");
  await step(page, "t23-gsat", "1-writing-home", async () => {
    await page.goto("/writing");
    await dismissNotices(page);
    await page
      .getByRole("group", { name: "題目類型" })
      .getByRole("button", { name: "考試英文" })
      .click();
    await page
      .getByRole("group", { name: "我今天有幾分鐘" })
      .getByRole("button", { name: "30 分鐘內" })
      .click();
  });
  await step(page, "t23-gsat", "2-prompt", () =>
    page.getByRole("link", { name: /Rainy Bus Stop|Bus Stop/i }).click(),
  );
  await writeDayOne(page, "t23-gsat", true);
  await step(page, "t23-gsat", "5-overview", () =>
    page.getByRole("link", { name: "回到這一週" }).click(),
  );
});

test("T24 free: Day 2 back-translation, reading the Chinese, then more practice (P11 IELTS 大學生)", async ({
  page,
}) => {
  const device = test.info().project.name;
  await signInWithEmail(
    page,
    `ux-back-${device}`,
    `ux-back-${device}@example.com`,
  );
  await setToday(page, "2026-11-16");
  await step(page, "t24-back", "1-settings", async () => {
    await page.goto("/writing/settings");
    await dismissNotices(page);
    await page.getByRole("radio", { name: /看中文 → 寫出英文/ }).check();
  });
  await step(page, "t24-back", "2-day1-save", async () => {
    await page.goto("/writing/daily-perfect-weekend/day/1");
    await page
      .getByRole("textbox", { name: "你的文章" })
      .fill(
        "My perfect weekend would start slowly. On Saturday I would go to the park with my sister, and we would eat lunch by the river.",
      );
    await page.getByRole("button", { name: "只儲存，不批改" }).first().click();
    await page.getByRole("button", { name: "略過自評，直接儲存" }).click();
  });
  await setToday(page, "2026-11-17");
  await step(page, "t24-back", "3-day2", () =>
    page.goto("/writing/daily-perfect-weekend/day/2"),
  );
  await step(page, "t24-back", "4-checked", async () => {
    await page
      .getByRole("textbox", { name: "這句的英文" })
      .fill("My perfect weekend would start slowly.");
    await page.getByRole("button", { name: "檢查：有點確定" }).click();
  });
  await step(page, "t24-back", "5-more", () =>
    page.getByRole("heading", { name: "更多練習" }).scrollIntoViewIfNeeded(),
  );
});

test("T25 free: my own prompt (an email to the landlord), saved, then the AI's review (P12 留學生寫 Email)", async ({
  page,
}) => {
  const device = test.info().project.name;
  await signInWithEmail(
    page,
    `ux-own-${device}`,
    `ux-own-${device}@example.com`,
  );
  await setToday(page, "2026-11-16");
  await step(page, "t25-own", "1-new", async () => {
    await page.goto("/writing/new");
    await dismissNotices(page);
  });
  await step(page, "t25-own", "2-overview", async () => {
    await page
      .getByRole("textbox", { name: "題目" })
      .fill("Write an email to my landlord: the heater in my room is broken.");
    await page.getByRole("button", { name: "開始寫" }).click();
  });
  await step(page, "t25-own", "3-day1", () =>
    page.getByRole("link", { name: "開始第 1 天" }).click(),
  );
  await step(page, "t25-own", "4-saved", async () => {
    await page
      .getByRole("textbox", { name: "你的文章" })
      .fill(
        "Dear Mr. Brown, I am writing because the heater in my room do not work since Monday. It is very cold at night. Could you send someone to fix it this week? Thank you. Best regards, Amy",
      );
    await page.getByRole("button", { name: "只儲存，不批改" }).first().click();
    await page.getByRole("button", { name: "略過自評，直接儲存" }).click();
  });
  await step(page, "t25-own", "5-review-later", () =>
    page.getByRole("button", { name: "請 AI 批改" }).click(),
  );
});

test("T26 free: a 5-minute chat as a teen, a tip, ending early (P13 學測作文高三生)", async ({
  page,
}) => {
  const device = test.info().project.name;
  await signInWithEmail(
    page,
    `ux-chat-${device}`,
    `ux-chat-${device}@example.com`,
  );
  await step(page, "t26-chat", "1-setup", async () => {
    await page.goto("/writing/chat");
    await dismissNotices(page);
    await page.getByRole("radio", { name: /同學/ }).check();
    await page.getByRole("checkbox", { name: /未滿 18 歲/ }).check();
  });
  await step(page, "t26-chat", "2-room", () =>
    page.getByRole("button", { name: "開始聊天" }).click(),
  );
  await step(page, "t26-chat", "3-tip", async () => {
    const box = page.getByRole("textbox", { name: /傳訊息給/ });
    await box.fill("Yesterday i go to the library with my classmate.");
    await box.press("Enter");
    await page.getByText("有建議").click();
  });
  await step(page, "t26-chat", "4-summary", () =>
    page.getByRole("button", { name: "提早結束" }).click(),
  );
});

/** Writes back one sentence of the day (fairly sure; skips "why"). */
async function backOne(page: Page, text = "something else entirely") {
  await page.locator("#back-answer").fill(text);
  await page.getByRole("button", { name: "檢查：有點確定" }).click();
  const skip = page.getByRole("button", { name: "略過", exact: true });
  if (await skip.isVisible()) await skip.click();
  await page
    .getByRole("button", { name: /^(下一句|完成今天的練習|完成額外練習)$/ })
    .click();
}

/** A guest's Day 1, saved only, so Day 2 opens the next day. */
async function guestDayOne(page: Page) {
  await page.goto("/writing/daily-perfect-weekend/day/1");
  await dismissNotices(page);
  await page
    .getByRole("textbox", { name: "你的文章" })
    .fill(
      "My perfect weekend would start slowly. On Saturday I would go to the park with my sister, and we would eat lunch by the river.",
    );
  // A guest scores it; signed in, it's saved without a review.
  const self = page.getByRole("button", { name: "送出並自己評分" });
  const save = page.getByRole("button", { name: "只儲存，不批改" }).first();
  await self.or(save).first().click();
  await page.getByRole("button", { name: "略過自評，直接儲存" }).click();
}

test("T27 free, phone: Day 2 in short breaks — leave at sentence 3, come back, finish, extra practice, leave again (P4 上班族)", async ({
  page,
}) => {
  const device = test.info().project.name;
  await signInWithEmail(
    page,
    `ux-break-${device}`,
    `ux-break-${device}@example.com`,
  );
  await setToday(page, "2026-11-16");
  await guestDayOne(page);
  await setToday(page, "2026-11-17");
  await step(page, "t27-break", "1-day2", () =>
    page.goto("/writing/daily-perfect-weekend/day/2"),
  );
  await step(page, "t27-break", "2-two-done", async () => {
    await backOne(page);
    await backOne(page);
  });
  await step(page, "t27-break", "3-back-later", async () => {
    await page.goto("/");
    await page.goto("/writing/daily-perfect-weekend/day/2");
    await expect(
      page.getByRole("progressbar", { name: /^第 3／/ }),
    ).toBeVisible();
  });
  await step(page, "t27-break", "4-result", async () => {
    for (let i = 0; i < 8; i++) {
      if (
        await page
          .getByRole("heading", { name: /今天的練習完成了/ })
          .isVisible()
      )
        break;
      await backOne(page);
    }
  });
  await step(page, "t27-break", "5-extra", async () => {
    await page.getByRole("button", { name: "額外練習" }).click();
    await backOne(page);
  });
  await step(page, "t27-break", "6-extra-resumed", async () => {
    await page.reload();
    await page.getByRole("button", { name: /繼續額外練習/ }).click();
  });
  await step(page, "t27-break", "7-extra-ended", async () => {
    await page.getByRole("button", { name: "結束額外練習" }).click();
    await expect(
      page.getByRole("heading", { name: "額外練習完成了！" }),
    ).toBeVisible();
  });
});

test("T28 guest: the learning helps on a first try — hints, how sure, where it went wrong; settings (P14 英文初級成人)", async ({
  page,
}) => {
  await setToday(page, "2026-11-16");
  await guestDayOne(page);
  await setToday(page, "2026-11-17");
  await step(page, "t28-helps", "1-day2-hint", () =>
    page.goto("/writing/daily-perfect-weekend/day/2"),
  );
  await step(page, "t28-helps", "2-sure-wrong", async () => {
    await page.locator("#back-answer").fill("My weekend is start slow");
    await page.getByRole("button", { name: "檢查：很確定" }).click();
    await expect(
      page.getByRole("textbox", { name: /你覺得錯在哪裡/ }),
    ).toBeVisible();
  });
  await step(page, "t28-helps", "3-explained", async () => {
    await page
      .getByRole("textbox", { name: /你覺得錯在哪裡/ })
      .fill("動詞好像不對");
    await page.getByRole("button", { name: "看答案" }).click();
  });
  await step(page, "t28-helps", "4-settings", async () => {
    await page.goto("/writing/settings");
    await page
      .getByRole("heading", { name: "學習輔助" })
      .scrollIntoViewIfNeeded()
      .catch(() => {});
    await page.getByText("學習輔助").first().scrollIntoViewIfNeeded();
  });
});

test.describe("US Pacific", () => {
  // A learner in the US (D139): the calendar keeps their own dates.
  test.use({ timezoneId: "America/Los_Angeles" });
  test("T29 free, US Pacific: the writing calendar and the home calendar's filter (P12 留學生寫 Email)", async ({
    page,
  }) => {
    const device = test.info().project.name;
    await page.emulateMedia({ colorScheme: "dark" });
    await signInWithEmail(
      page,
      `ux-wcal-${device}`,
      `ux-wcal-${device}@example.com`,
    );
    await setToday(page, "2026-11-16");
    await guestDayOne(page);
    await setToday(page, "2026-11-17");
    await page.goto("/writing/daily-perfect-weekend/day/2");
    for (let i = 0; i < 8; i++) {
      if (
        await page
          .getByRole("heading", { name: /今天的練習完成了/ })
          .isVisible()
      )
        break;
      await backOne(page);
    }
    await step(page, "t29-calendar", "1-writing-calendar", async () => {
      await page.goto("/writing");
      await page.getByTestId("writing-calendar").scrollIntoViewIfNeeded();
    });
    await step(page, "t29-calendar", "2-day-before", () =>
      page
        .getByTestId("writing-calendar")
        .getByRole("button", { name: /^11月16日/ })
        .click(),
    );
    // Writing's own streak (D214); the home page's calendar is listening's.
    await step(page, "t29-calendar", "3-writing-streak", () =>
      page.getByTestId("writing-streak").scrollIntoViewIfNeeded(),
    );
  });
});

test("T30 paid: extra practice with the AI check, then My quota (P11 IELTS 大學生)", async ({
  page,
}) => {
  await signInAsPaid(page);
  await setToday(page, "2026-11-23");
  await page.goto("/writing/daily-perfect-weekend/day/1");
  // The paid account is shared by the three devices: Day 1 may be done.
  await page.waitForLoadState("networkidle");
  if (
    await page
      .getByRole("textbox", { name: "你的文章" })
      .isVisible()
      .catch(() => false)
  ) {
    await guestDayOne(page);
  }
  await setToday(page, "2026-11-24");
  await step(page, "t30-ai", "1-day2", async () => {
    await page.goto("/writing/daily-perfect-weekend/day/2");
    await dismissNotices(page);
    for (let i = 0; i < 8; i++) {
      if (
        await page
          .getByRole("heading", { name: /今天的練習完成了/ })
          .isVisible()
      )
        break;
      await backOne(page);
    }
  });
  await step(page, "t30-ai", "2-extra", async () => {
    await page
      .getByRole("button", { name: /^(額外練習|再練一組|繼續額外練習.*)$/ })
      .click();
    await backOne(page, "My weekend starts slowly");
  });
  await step(page, "t30-ai", "3-checked", async () => {
    await page.getByRole("button", { name: "結束額外練習" }).click();
    await expect(page.getByText(/AI 已批改|AI 批改/).first()).toBeVisible();
  });
  await step(page, "t30-ai", "4-quota", () => page.goto("/account/usage"));
});

test("T31 guest, phone: the evening review at 22:00 (P13 學測作文高三生)", async ({
  page,
}) => {
  await setToday(page, "2026-11-16");
  await guestDayOne(page);
  await setToday(page, "2026-11-17");
  await page.goto("/writing/daily-perfect-weekend/day/2");
  await backOne(page, "My perfect weekend would start slowly.");
  await page.clock.setFixedTime(new Date("2026-11-17T22:05:00+08:00"));
  await step(page, "t31-bedtime", "1-reminder", () => page.goto("/writing"));
  await step(page, "t31-bedtime", "2-review", () =>
    page.getByRole("link", { name: "開始回顧" }).click(),
  );
  await step(page, "t31-bedtime", "3-result", async () => {
    await page
      .getByRole("textbox", { name: "第 1 句" })
      .fill("my perfect weekend would start slowly");
    await page.getByRole("button", { name: "對照今天的句子" }).click();
  });
});

test("T32 guest: Day 30 — write it again and compare days 1, 7, and 30 (P11 IELTS 大學生)", async ({
  page,
}) => {
  await setToday(page, "2026-11-30");
  await page.goto("/writing");
  await page.evaluate(() => {
    const essay = (text: string, date: string, percent: number) => ({
      done: true,
      date,
      essay: text,
      self: { criteria: [], percent, weak: [] },
    });
    localStorage.setItem(
      "ll-writing:v1:daily-perfect-weekend",
      JSON.stringify({
        promptId: "daily-perfect-weekend",
        week: 1,
        startedAt: "2026-11-01",
        status: "passed",
        rule: { kind: "beat" },
        days: {
          1: essay("My weekend is good. I go park.", "2026-11-01", 50),
          7: essay(
            "My perfect weekend would start slowly, and then I would go to the park.",
            "2026-11-07",
            70,
          ),
        },
        history: [],
        updatedAt: "2026-11-07T10:00:00.000Z",
      }),
    );
  });
  await step(page, "t32-day30", "1-invite", () => page.reload());
  await step(page, "t32-day30", "2-write", () =>
    page.getByRole("link", { name: "再寫一次" }).click(),
  );
  await step(page, "t32-day30", "3-compare", async () => {
    await page
      .getByRole("textbox", { name: "你的文章" })
      .fill(
        "My perfect weekend would start slowly. First, I would sleep late, and then my family and I would cook a big breakfast together.",
      );
    await page.getByRole("button", { name: "送出並自己評分" }).click();
    for (const select of await page.getByRole("combobox").all())
      await select.selectOption("4");
    await page.getByRole("button", { name: "完成評分" }).click();
    await page
      .getByRole("heading", { name: "第 1、7、30 天的比較" })
      .scrollIntoViewIfNeeded();
  });
});

test("T33 guest, keyboard only: Day 2 with Enter and the confidence buttons; the calendar's day names (P6 無障礙)", async ({
  page,
}) => {
  await setToday(page, "2026-11-16");
  await guestDayOne(page);
  await setToday(page, "2026-11-17");
  await step(page, "t33-keys", "1-day2", () =>
    page.goto("/writing/daily-perfect-weekend/day/2"),
  );
  await step(page, "t33-keys", "2-enter-asks", async () => {
    await page.locator("#back-answer").fill("My perfect weekend");
    await page.locator("#back-answer").press("Enter");
    await expect(
      page.getByRole("alert").filter({ hasText: "按下你有多確定" }),
    ).toBeVisible();
  });
  await step(page, "t33-keys", "3-tab-to-sure", async () => {
    await page.keyboard.press("Tab");
    await page.keyboard.press("Enter");
  });
  await step(page, "t33-keys", "4-calendar", async () => {
    await page.goto("/writing");
    await page.getByTestId("writing-calendar").scrollIntoViewIfNeeded();
  });
});

for (const [zone, label] of [
  ["Asia/Taipei", "Taiwan"],
  ["America/Chicago", "US Central"],
] as const) {
  test.describe(label, () => {
    test.use({ timezoneId: zone });

    test(`T34 Beta tester, ${label}: the guide, sign up, level test, Day 1's first sentence, notes, writing Day 1, report a problem (P3 留學生, P15 多益大學生, P8 高三生, P4 上班族, P14 英文初級成人)`, async ({
      page,
    }) => {
      const device = test.info().project.name;
      const id = `ux-beta-${label.replace(" ", "")}-${device}`;
      const t = `t34-beta-${label.replace(" ", "").toLowerCase()}`;
      await setToday(page, "2026-11-26");
      await step(page, t, "1-guide", async () => {
        await page.goto("/beta");
        await expect(
          page.getByRole("heading", { name: "Beta 測試者須知" }),
        ).toBeVisible();
      });
      await signInWithEmail(page, id, `${id}@example.com`);
      // A new account sees the first-visit guide (D61); only the terms
      // notice is closed, so the screenshot shows what a tester sees.
      await step(page, t, "2-home-after-sign-up", async () => {
        await page.goto("/");
        const ok = page.getByRole("button", { name: "知道了" });
        if (await ok.count()) await ok.first().click();
        await expect(
          page.getByRole("heading", { name: "第一次來？這樣練" }),
        ).toBeVisible();
      });
      await step(page, t, "3-level-test", async () => {
        await page.getByRole("link", { name: "先做 2 分鐘程度測驗" }).click();
        await page.getByRole("button", { name: "開始測驗" }).click();
        const field = page.getByLabel("你聽到的句子");
        await field.fill("can I see your passport");
        await field.press("Enter");
        await expect(page.getByText("建議的程度")).toBeVisible();
      });
      await step(page, t, "4-day1-first-sentence", async () => {
        await page.goto("/videos/sintel/day/1");
        await dismissNotices(page);
        const input = page.getByRole("textbox", { name: "你聽到的句子" });
        await input.fill(sintel.sentences[0].en);
        await page.getByRole("button", { name: "送出" }).click();
        await expect(page.getByText(/這句正確率/)).toBeVisible();
      });
      await step(page, t, "5-writing-day1", async () => {
        await page.goto("/writing");
        await dismissNotices(page);
        await page
          .getByRole("group", { name: "題目類型" })
          .getByRole("button", { name: "考試英文" })
          .click();
        await page
          .getByRole("link", { name: /TOEIC|多益/ })
          .first()
          .click();
      });
      await step(page, t, "6-report-from-menu", async () => {
        await page.getByRole("button", { name: /帳號/ }).first().click();
        await page.getByRole("link", { name: "回報問題" }).click();
        await expect(page).toHaveURL(/\/feedback\?from=/);
        await expect(page.getByRole("textbox")).toBeVisible();
      });
    });
  });
}

test("T35 guest: find the new classics, junior and senior high, and GSAT-style materials, and the new writing prompts (P8 高三生, P1 國中生, P15 多益大學生)", async ({
  page,
}) => {
  await step(page, "t35-series", "1-learn-index", () => page.goto("/learn"));
  await step(page, "t35-series", "2-learn-classics", () =>
    page.goto("/learn/classics"),
  );
  await step(page, "t35-series", "3-learn-school", () =>
    page.goto("/learn/school"),
  );
  await step(page, "t35-series", "4-writing-diary", async () => {
    await page.goto("/writing");
    await dismissNotices(page);
    await page
      .getByRole("group", { name: "題目類型" })
      .getByRole("button", { name: "日常短文" })
      .click();
  });
});

// ------------------------------------------------- seven-day journeys

/**
 * T36 (D253): each persona walks a whole listening week and a whole
 * writing week with the defaults a new learner gets (Day 7 dictation
 * only, D260; Days 2–6 each their own way, D219), a calendar day apart
 * with page.clock, in their own time zone. Each persona is pinned to one
 * device so the eight weeks cover the three devices and both time zones
 * without running every week three times. The home page is shown on the
 * mornings between days, to judge whether they'd come back.
 */
type Journey = {
  code: string;
  who: string;
  device: "iphone15" | "pixel7" | "desktop";
  zone: "Asia/Taipei" | "America/Chicago";
  account: "guest" | "free" | "paid";
  listen: { id: string; sentences: string[] };
  plan?: "both" | "none";
  mic: boolean;
  keyboard?: boolean;
  prompt: string;
};
const officialListen = {
  id: `p-${official.id}`,
  sentences: official.practice_sentences.map((s) => s.en),
};
const toeicListen = {
  id: `p-${mock.examToeic.id}`,
  sentences: mock.examToeic.practice_sentences.map((s) => s.en),
};
const journeys: Journey[] = [
  {
    code: "p3",
    who: "P3 UIUC 留學生",
    device: "desktop",
    zone: "America/Chicago",
    account: "free",
    listen: officialListen,
    mic: true,
    prompt: "email-formal-internship-inquiry",
  },
  {
    code: "p15",
    who: "P15 多益大學生",
    device: "pixel7",
    zone: "Asia/Taipei",
    account: "free",
    listen: toeicListen,
    mic: true,
    prompt: "toeic-email-catering-order",
  },
  {
    code: "p16",
    who: "P16 雅思留學生",
    device: "desktop",
    zone: "America/Chicago",
    account: "paid",
    listen: officialListen,
    plan: "both",
    mic: true,
    prompt: "ielts-task2-living-alone",
  },
  {
    code: "p8",
    who: "P8 學測高三生",
    device: "iphone15",
    zone: "Asia/Taipei",
    account: "guest",
    listen: officialListen,
    plan: "both",
    mic: true,
    prompt: "gsat-essay-graduation-trip",
  },
  {
    code: "p1",
    who: "P1 會考國中生",
    device: "pixel7",
    zone: "Asia/Taipei",
    account: "guest",
    listen: officialListen,
    mic: true,
    prompt: "cap-my-favorite-season",
  },
  {
    code: "p4",
    who: "P4 時間零碎的上班族",
    device: "iphone15",
    zone: "Asia/Taipei",
    account: "free",
    listen: toeicListen,
    mic: false,
    prompt: "daily-morning-commute",
  },
  {
    code: "p14",
    who: "P14 英文初級成人",
    device: "iphone15",
    zone: "Asia/Taipei",
    account: "guest",
    listen: officialListen,
    plan: "none",
    mic: false,
    prompt: "daily-my-desk",
  },
  {
    code: "p6",
    who: "P6 無障礙",
    device: "desktop",
    zone: "Asia/Taipei",
    account: "guest",
    listen: officialListen,
    mic: false,
    keyboard: true,
    prompt: "diary-small-win-today",
  },
];

/** Evening study time on day n, in the persona's own zone. */
async function journeyDay(page: Page, zone: Journey["zone"], n: number) {
  const date = `2026-12-${String(n).padStart(2, "0")}`;
  const at =
    zone === "Asia/Taipei"
      ? `${date}T21:00:00+08:00`
      : `${date}T20:00:00-06:00`;
  await page.clock.setFixedTime(new Date(at));
}

const JOURNEY_ESSAY =
  "I think this is a good idea for many people. First, it save time and money. Second, people can learn new things and meet friends. However, some people may feel tired because they have too much work. In conclusion, i believe the good points are more than the bad points.";
const JOURNEY_ESSAY_7 =
  "I believe this is a good idea for many people. First, it saves time and money, so people can do more things they enjoy. Second, people can learn new skills and meet new friends. However, some people may feel tired because they have too much work. In conclusion, I believe the advantages are greater than the disadvantages.";

/** Clicks, taps, or (keyboard only) focuses and presses Enter. */
async function act(
  page: Page,
  locator: ReturnType<Page["locator"]>,
  keyboard?: boolean,
) {
  if (keyboard) {
    await locator.focus();
    await page.keyboard.press("Enter");
  } else await press(page, locator);
}

/** Shadows every sentence of the day, with or without a microphone. */
async function journeyShadow(page: Page, j: Journey) {
  // Day 7 of a week without dictation ends on the week's result.
  const done = page.getByText(/今天的跟讀完成了！|週結果/).first();
  for (let i = 0; i < 40 && !(await done.isVisible()); i++) {
    const start = page.getByRole("button", { name: "開始練習" });
    const said = page.getByRole("button", { name: "我念完了" });
    const next = page.getByRole("button", { name: /^(下一句|查看結果)$/ });
    const play = page.getByRole("button", { name: "播放並跟讀" });
    if (await start.isVisible()) await act(page, start, j.keyboard);
    else if (await said.isVisible()) await act(page, said, j.keyboard);
    else if (await next.isVisible()) await act(page, next, j.keyboard);
    else if (await play.isVisible()) await act(page, play, j.keyboard);
    else await page.waitForTimeout(500);
  }
  await expect(done).toBeVisible({ timeout: 20_000 });
}

/** Dictates every sentence, the last word of the first one missed. */
async function journeyDictate(page: Page, j: Journey) {
  const input = page.getByRole("textbox", { name: "你聽到的句子" });
  for (const [i, en] of j.listen.sentences.entries()) {
    await input.fill(i === 0 ? en.split(" ").slice(0, -1).join(" ") : en);
    if (j.keyboard) await input.press("Enter");
    else await page.getByRole("button", { name: "送出" }).click();
    await act(
      page,
      page.getByRole("button", {
        name: i === j.listen.sentences.length - 1 ? "查看結果" : "下一句",
      }),
      j.keyboard,
    );
  }
}

/** Answers whatever a writing day (2–6) asks until its result. */
async function journeyDrills(page: Page) {
  const done = page.getByRole("heading", { name: /今天的練習完成了/ });
  for (let n = 0; n < 24 && !(await done.isVisible()); n++) {
    const next = page.getByRole("button", {
      name: /^(下一句|看完了|完成今天的練習)$/,
    });
    const gaps = page.getByRole("textbox", { name: /^第 \d+ 個空格$/ });
    const answer = page.locator("#back-answer");
    const choice = page.getByTestId("practice-choice");
    if (await choice.isVisible()) {
      // Which version to practice (D218): the AI's, else the model.
      const start = choice.getByRole("button", { name: /^請 AI 修改我的文章/ });
      const choose = choice.getByRole("button", { name: "選這個版本來練習" });
      const model = choice.getByRole("button", { name: "改用範文練習" });
      if (await start.isVisible()) await start.click();
      if (await choose.isVisible()) await choose.click();
      else if (await model.isVisible()) await model.click();
      await choice.waitFor({ state: "detached" }).catch(() => {});
      continue;
    }
    if (await page.getByTestId("listen-read").isVisible()) {
      await next.click();
    } else if ((await gaps.count()) > 0 && !(await gaps.first().isDisabled())) {
      for (const gap of await gaps.all()) await gap.fill("the");
      await page.getByRole("button", { name: "檢查", exact: true }).click();
      await next.click();
    } else if (await answer.isVisible()) {
      await answer.fill("I think this is a good idea for many people.");
      const sure = page.getByRole("button", { name: "檢查：有點確定" });
      if (await sure.isVisible()) await sure.click();
      else
        await page.getByRole("button", { name: "檢查", exact: true }).click();
      const skip = page.getByRole("button", { name: "略過", exact: true });
      if (await skip.isVisible()) await skip.click();
      await next.click();
    } else if (await next.isVisible()) {
      await next.click();
    } else await page.waitForTimeout(500);
  }
  await expect(done).toBeVisible();
}

/** Writes an essay and finishes the day (AI feedback or self-scoring). */
async function journeyEssay(page: Page, j: Journey, text: string) {
  const box = page.getByRole("textbox", { name: "你的文章" });
  await box.fill(text);
  if (j.account === "guest") {
    await page.getByRole("button", { name: "送出並自己評分" }).click();
    await page.getByRole("button", { name: "完成評分" }).click();
  } else {
    await page.getByRole("button", { name: "送出，取得 AI 回饋" }).click();
    await expect(page.getByRole("heading", { name: "整體分數" })).toBeVisible();
  }
}

for (const j of journeys) {
  test.describe(j.who, () => {
    test.use({
      timezoneId: j.zone,
      classicDictationPlan: false,
      classicWritingDays: false,
      // The version to practice is chosen in journeyDrills, as seen.
      passPracticeChoice: false,
    });
    test(`T36 ${j.who}: a whole listening week and a whole writing week (${j.device}, ${j.zone})`, async ({
      page,
    }) => {
      test.skip(test.info().project.name !== j.device, "one device each");
      test.setTimeout(600_000);
      const t = `t36-${j.code}`;
      if (j.account === "free") {
        await signInWithEmail(
          page,
          `ux-week-${j.code}`,
          `ux-week-${j.code}@example.com`,
        );
      }
      if (j.account === "paid") await signInAsPaid(page);
      if (!j.mic) {
        await page.addInitScript(() => {
          localStorage.setItem("usability-no-mic", "1");
          localStorage.setItem("ll-hands-free:v1", "off");
        });
      }
      await microphone(page);

      // Day 1: the material page, the plan, then the first day.
      await journeyDay(page, j.zone, 1);
      await step(page, t, "l0-practice-page", async () => {
        await page.goto(`/videos/${j.listen.id}`);
        await dismissNotices(page);
        if (j.plan) {
          await act(
            page,
            page.getByTestId("dictation-plan").getByRole("radio", {
              name: new RegExp(
                j.plan === "both" ? "第 1 天和最後一天都聽寫" : "不聽寫",
              ),
            }),
            j.keyboard,
          );
        }
      });
      for (let n = 1; n <= 7; n++) {
        await journeyDay(page, j.zone, n);
        if (n === 2 || n === 5) {
          await step(page, t, `l${n}-home-before`, () => page.goto("/"));
        }
        const ok = await step(page, t, `l${n}-day`, async () => {
          await page.goto(`/videos/${j.listen.id}/day/${n}`);
          await dismissNotices(page);
          const heading = page.getByRole("heading", {
            name: new RegExp(`第 ${n} 天：.*(跟讀|聽寫)`),
          });
          await expect(heading).toBeVisible();
          if (/跟讀/.test(await heading.innerText()))
            await journeyShadow(page, j);
          else await journeyDictate(page, j);
        });
        if (!ok) break;
      }
      await step(page, t, "l8-week-result", () =>
        page.goto(`/videos/${j.listen.id}`),
      );

      // The writing week, starting the same days.
      await journeyDay(page, j.zone, 1);
      await step(page, t, "w0-prompt", async () => {
        await page.goto(`/writing/${j.prompt}`);
        await dismissNotices(page);
      });
      for (let n = 1; n <= 7; n++) {
        await journeyDay(page, j.zone, n);
        if (n === 3) {
          await step(page, t, `w${n}-home-before`, () => page.goto("/"));
        }
        const ok = await step(page, t, `w${n}-day`, async () => {
          await page.goto(`/writing/${j.prompt}/day/${n}`);
          await dismissNotices(page);
          if (n === 1) await journeyEssay(page, j, JOURNEY_ESSAY);
          else if (n === 7) {
            await journeyEssay(page, j, JOURNEY_ESSAY_7);
            await expect(
              page.getByRole("heading", { name: "這一週的成果" }),
            ).toBeVisible();
          } else await journeyDrills(page);
        });
        if (!ok) break;
      }
      await journeyDay(page, j.zone, 8);
      await step(page, t, "w8-home-next-week", () => page.goto("/"));
      await step(page, t, "w9-library", () => page.goto("/explore"));
    });
  });
}
