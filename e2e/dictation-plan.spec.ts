import type { Page } from "@playwright/test";
import mock from "./mock-supabase/practices.json";
import { expect, setToday, signInAsAuthor, test } from "./fixtures";

/**
 * Which days dictate (D260), through the UI on one audio material: the
 * default (Day 7 only), no dictation, and Day 1 and Day 7 chosen on the
 * video page. Shadowing without a microphone ("I said it"). The classic
 * plan's whole week is in full-week.spec.ts.
 */
test.use({ classicDictationPlan: false });

const id = `p-${mock.ready.id}`;
const sentences = mock.ready.practice_sentences.map((s) => s.en);
const day = (n: number) => `2026-11-0${n}`;

async function dictation(page: Page, answer: (en: string) => string) {
  const input = page.getByRole("textbox", { name: "你聽到的句子" });
  for (const [i, en] of sentences.entries()) {
    await input.fill(answer(en));
    await page.getByRole("button", { name: "送出" }).click();
    await page
      .getByRole("button", {
        name: i === sentences.length - 1 ? "查看結果" : "下一句",
      })
      .click();
  }
}

async function shadowing(page: Page) {
  for (const [i] of sentences.entries()) {
    await expect(
      page.getByText(`第 ${i + 1} / ${sentences.length} 句`),
    ).toBeVisible();
    await page.getByRole("button", { name: "我念完了" }).click();
  }
}

async function shadowDay(page: Page, n: number) {
  await setToday(page, day(n));
  await page.goto(`/videos/${id}/day/${n}`);
  await expect(
    page.getByRole("heading", { name: `第 ${n} 天：跟讀` }),
  ).toBeVisible();
  await shadowing(page);
}

test.beforeEach(async ({ page }) => {
  await signInAsAuthor(page);
  await page.addInitScript(() => {
    const w = window as unknown as Record<string, unknown>;
    delete w.SpeechRecognition;
    delete w.webkitSpeechRecognition;
    localStorage.setItem("ll-hands-free:v1", "off");
  });
});

test("by default only Day 7 dictates, and finishing it passes the week", async ({
  page,
}) => {
  test.setTimeout(60_000);
  await setToday(page, day(1));
  await page.goto(`/videos/${id}`);
  const plan = page.getByTestId("dictation-plan");
  await expect(
    plan.getByRole("radio", { name: /只有最後一天聽寫/ }),
  ).toBeChecked();
  await expect(plan.getByText("推薦")).toBeVisible();
  await expect(
    page.getByRole("link", { name: "開始第 1 天：跟讀" }),
  ).toBeVisible();

  for (let n = 1; n <= 6; n++) await shadowDay(page, n);

  // Once a day is done the plan is fixed for the week.
  await page.goto(`/videos/${id}`);
  await expect(plan).toHaveText(
    "聽寫安排：只有最後一天聽寫（下一週開始前可以更改）",
  );

  await setToday(page, day(7));
  await page.goto(`/videos/${id}/day/7`);
  await expect(
    page.getByRole("heading", { name: "第 7 天：聽寫" }),
  ).toBeVisible();
  // Every word wrong: with no Day 1 to beat, finishing still passes.
  await dictation(page, () => "zzz");
  await expect(page.getByText("第 1 週結果")).toBeVisible();
  await expect(
    page.getByText("通過！這支影片的七天循環完成了。"),
  ).toBeVisible();
  await expect(page.getByRole("heading", { name: "逐句結果" })).toBeVisible();
  // No Day 1 → Day 7 comparison without Day 1 dictation.
  await expect(page.getByRole("heading", { name: "逐句比較" })).toHaveCount(0);
  await expect(page.getByText(/進步 \d+ 個百分點|和第 1 天一樣/)).toHaveCount(
    0,
  );
});

test("no dictation: seven days of shadowing pass the week", async ({
  page,
}) => {
  test.setTimeout(60_000);
  await setToday(page, day(1));
  await page.goto(`/videos/${id}`);
  await page.getByRole("radio", { name: /^不聽寫/ }).check();
  await expect(
    page.getByRole("link", { name: "開始第 1 天：跟讀" }),
  ).toBeVisible();

  for (let n = 1; n <= 7; n++) await shadowDay(page, n);

  await expect(page.getByText("第 1 週結果")).toBeVisible();
  await expect(page.getByText("通過！七天的跟讀都完成了。")).toBeVisible();
  await expect(page.getByRole("heading", { name: "逐句比較" })).toHaveCount(0);

  await page.goto(`/videos/${id}`);
  await expect(page.getByText("已通過")).toBeVisible();
});

test("Day 1 and Day 7, chosen on the video page, start with dictation", async ({
  page,
}) => {
  await setToday(page, day(1));
  await page.goto(`/videos/${id}`);
  await page.getByRole("radio", { name: /第 1 天和最後一天都聽寫/ }).check();
  await page.getByRole("link", { name: "開始第 1 天：聽寫" }).click();
  await expect(
    page.getByRole("heading", { name: "第 1 天：精聽聽寫" }),
  ).toBeVisible();
  await dictation(page, (en) => en);

  await page.goto(`/videos/${id}`);
  await expect(page.getByTestId("dictation-plan")).toHaveText(
    "聽寫安排：第 1 天和最後一天都聽寫（下一週開始前可以更改）",
  );
});
