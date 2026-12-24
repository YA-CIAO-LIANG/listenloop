import type { Page } from "@playwright/test";
import mock from "./mock-supabase/practices.json";
import { expect, setToday, signInAsAuthor, test } from "./fixtures";

/**
 * A shadowing sentence that passed can still be replayed and read again
 * (D273): the new try's coverage shows, and a worse one never un-passes
 * the sentence. Done sentences in the list open again too.
 */
const id = `p-${mock.ready.id}`;
const sentences = mock.ready.practice_sentences.length;

async function open(page: Page) {
  await setToday(page, "2026-11-02");
  await signInAsAuthor(page);
  await page.addInitScript(
    ([id, n]) => {
      const w = window as unknown as Record<string, unknown>;
      // A stand-in recognizer: hears `window.llSaid`, or the sentence on
      // the page when it isn't set.
      class FakeRecognition {
        onresult: ((e: unknown) => void) | null = null;
        onerror: ((e: unknown) => void) | null = null;
        onend: (() => void) | null = null;
        start() {
          setTimeout(() => {
            const said =
              (w.llSaid as string | undefined) ??
              document.querySelector("p[lang=en].text-sentence")?.textContent ??
              "";
            const result = Object.assign([{ transcript: said }], {
              isFinal: true,
            });
            this.onresult?.({ results: [result] });
          }, 50);
        }
        stop() {
          this.onend?.();
        }
        abort() {}
      }
      w.SpeechRecognition = FakeRecognition;
      w.webkitSpeechRecognition = FakeRecognition;
      localStorage.setItem("ll-hands-free:v1", "off");
      localStorage.setItem(
        `ll-progress:v1:${id}`,
        JSON.stringify({
          videoId: id,
          week: 1,
          startedAt: "2026-11-01",
          days: {
            "1": {
              done: true,
              date: "2026-11-01",
              score: 1,
              answers: Array(n).fill("the"),
            },
          },
          status: "in-progress",
          history: [],
        }),
      );
    },
    [id, sentences] as const,
  );
  await page.goto(`/videos/${id}/day/2`);
}

const firstRecord = (page: Page) =>
  page.evaluate((id) => {
    const saved = JSON.parse(localStorage.getItem(`ll-progress:v1:${id}`)!);
    return saved.days["2"].sentences[0];
  }, id);

test("a passed sentence can be replayed and read again without un-passing it", async ({
  page,
}) => {
  await open(page);
  await page.getByRole("button", { name: "播放並跟讀" }).click();
  await expect(page.getByText(/念完了 · 涵蓋率 100%/)).toBeVisible();
  await expect(page.getByRole("button", { name: "重播" })).toBeEnabled();

  // A worse try: this try's coverage shows, the record stays passed.
  await page.evaluate(() => {
    (window as unknown as { llSaid: string }).llSaid = "zzz";
  });
  await page.getByRole("button", { name: "再念一次" }).click();
  await expect(
    page.getByText(/涵蓋率 0%（門檻 60%） · 這句已經念完了/),
  ).toBeVisible();
  expect(await firstRecord(page)).toEqual({ done: true, coverage: 1 });

  // Moving on, then back to sentence 1 from the list.
  await page.evaluate(() => {
    delete (window as unknown as { llSaid?: string }).llSaid;
  });
  await page.getByRole("button", { name: "下一句" }).click();
  await expect(page.getByText(`第 2 / ${sentences} 句`)).toBeVisible();
  await expect(page.getByText(/念完了 · 涵蓋率 100%/)).toBeVisible();
  await page
    .getByRole("button", { name: /^重播或再念一次：/ })
    .first()
    .click();
  await expect(page.getByText(`第 1 / ${sentences} 句`)).toBeVisible();
  await page.getByRole("button", { name: "播放並跟讀" }).click();
  await expect(page.getByText(/念完了 · 涵蓋率 100%/)).toBeVisible();
  expect(await firstRecord(page)).toEqual({ done: true, coverage: 1 });
  // Every sentence is done: back to the day's result.
  await page.getByRole("button", { name: "查看結果" }).click();
  await expect(page.getByText("今天的跟讀完成了！")).toBeVisible();
});
