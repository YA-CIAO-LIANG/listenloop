import { devices, type Page } from "@playwright/test";
import {
  checkBackAnswer,
  expect,
  setToday,
  signInWithEmail,
  test,
} from "./fixtures";

/**
 * The writing workspace (D193): the task, the sound controls, and the
 * answer box are in view together on load, without scrolling, on a
 * desktop and on two emulated phones; with the keyboard up (the visible
 * height about halved), the box, the count, and the button still are.
 */
const PROMPT = "daily-perfect-weekend";

/** A phone keyboard takes about 45% of the screen. */
async function keyboardUp(page: Page) {
  const size = page.viewportSize()!;
  await page.setViewportSize({
    width: size.width,
    height: Math.round(size.height * 0.55),
  });
}

async function taskInView(page: Page, phone: boolean) {
  const workspace = page.getByTestId("writing-workspace");
  if (phone) {
    // One line on top that opens to the whole task.
    const summary = workspace.locator("summary");
    await expect(summary).toBeInViewport();
    await summary.click();
    await expect(workspace.getByText("評分重點").first()).toBeVisible();
    await summary.click();
  } else {
    await expect(
      workspace.getByRole("region", { name: "題目" }),
    ).toBeInViewport();
  }
}

/** Day 1 written and saved without a review (no AI). */
async function dayOneSaved(page: Page) {
  await setToday(page, "2026-11-11");
  await page.goto(`/writing/${PROMPT}/day/1`);
  await page
    .getByRole("textbox", { name: "你的文章" })
    .fill(
      "My perfect weekend would start slowly at home. On Saturday I go to the park with my brother. We eat lunch and talk about school.",
    );
  await page.getByRole("button", { name: "送出並自己評分" }).click();
  await page.getByRole("button", { name: "略過自評，直接儲存" }).click();
}

for (const device of ["desktop", "iPhone 15", "Pixel 7"] as const) {
  const phone = device !== "desktop";
  test.describe(device, () => {
    if (phone) {
      // eslint-disable-next-line @typescript-eslint/no-unused-vars
      const { defaultBrowserType, ...rest } = devices[device];
      test.use(rest);
    } else {
      test.use({ viewport: { width: 1280, height: 800 } });
    }

    test("Day 1: the task and the answer box together", async ({ page }) => {
      await setToday(page, "2026-11-11");
      await page.goto(`/writing/${PROMPT}/day/1`);
      const box = page.getByRole("textbox", { name: "你的文章" });
      await expect(box).toBeEnabled();
      await expect(box).toBeInViewport();
      const submit = page.getByRole("button", { name: /送出/ });
      await expect(submit).toBeInViewport();
      expect(await page.evaluate(() => window.scrollY)).toBe(0);
      // Opening the task on a phone brings the workspace to the top
      // (D230); the box and the button stay in view.
      await taskInView(page, phone);
      await expect(box).toBeInViewport();
      await expect(submit).toBeInViewport();

      await box.click();
      await box.fill("My perfect weekend would start slowly.");
      await keyboardUp(page);
      await expect(submit).toBeInViewport();
      await expect(box).toBeInViewport();
      await expect(
        page.locator('[aria-live="polite"]').filter({ hasText: /\d+ 字/ }),
      ).toBeInViewport();
    });

    test("Day 2: the sound, the box, and Check together", async ({ page }) => {
      await setToday(page, "2026-11-11");
      await page.goto(`/writing/${PROMPT}/day/1`);
      await page
        .getByRole("textbox", { name: "你的文章" })
        .fill("My perfect weekend would start slowly at home.");
      await page.getByRole("button", { name: "送出並自己評分" }).click();
      await page.getByRole("button", { name: "略過自評，直接儲存" }).click();
      await setToday(page, "2026-11-12");
      await page.goto(`/writing/${PROMPT}/day/2`);
      const replay = page.getByRole("button", { name: "重播" });
      const box = page.getByRole("textbox", { name: "聽到的英文句子" });
      // How sure is the Check (D202): its buttons stay in view too.
      const check = page.getByRole("button", { name: "檢查：很確定" });
      await expect(box).toBeVisible();
      for (const element of [replay, box, check]) {
        await expect(element).toBeInViewport();
      }
      expect(await page.evaluate(() => window.scrollY)).toBe(0);
      await box.click();
      await box.fill("My perfect weekend");
      await keyboardUp(page);
      for (const element of [replay, box, check]) {
        await expect(element).toBeInViewport();
      }
    });

    test("a checked sentence's result has the room (D230)", async ({
      page,
    }) => {
      await dayOneSaved(page);
      await setToday(page, "2026-11-12");
      await page.goto(`/writing/${PROMPT}/day/2`);
      const box = page.locator("#back-answer");
      await box.fill("something else entirely");
      await checkBackAnswer(page);
      const result = page
        .getByTestId("writing-workspace")
        .getByRole("status")
        .filter({ hasText: /寫對了|差一點/ });
      const next = page.getByRole("button", { name: "下一句" });
      // The whole result, the box, and Next on screen together.
      for (const element of [result, box, next]) {
        await expect(element).toBeInViewport({ ratio: 1 });
      }
      if (phone) {
        // The keyboard goes: Next has the focus (Enter goes on), and the
        // next sentence's box gets it back in the same tap.
        await expect(next).toBeFocused();
        await next.click();
        await expect(box).toBeFocused();
      }
    });

    test("cloze and listen-and-read show what they ask (D230)", async ({
      page,
    }) => {
      // Day 1, all of Day 2, and Day 3: longer than the default.
      test.setTimeout(90_000);
      await page.addInitScript(() =>
        localStorage.setItem(
          "ll-writing-settings:v1",
          JSON.stringify({ at: "2020-01-01T00:00:00.000Z" }),
        ),
      );
      await dayOneSaved(page);
      // Day 2, listen and read: both sentences readable on arrival.
      await setToday(page, "2026-11-12");
      await page.goto(`/writing/${PROMPT}/day/2`);
      const read = page.getByTestId("listen-read");
      await expect(read.getByText("正確版本")).toBeInViewport();
      await expect(read.locator("dd").nth(1)).toBeInViewport({ ratio: 1 });
      const seen = page.getByRole("button", { name: /^(下一句|看完了)$/ });
      await expect(seen).toBeInViewport();
      const done = page.getByRole("heading", { name: /今天的練習完成了/ });
      for (let step = 0; step < 12 && !(await done.isVisible()); step++) {
        await seen.click();
        await expect(seen.or(done).first()).toBeVisible();
      }

      // Day 3, cloze: the checked gaps and the sentence in view.
      await setToday(page, "2026-11-13");
      await page.goto(`/writing/${PROMPT}/day/3`);
      const gaps = page.getByRole("textbox", { name: /^第 \d 個空格$/ });
      await expect(gaps.first()).toBeEditable();
      for (const gap of await gaps.all()) await gap.fill("zzz");
      await page.getByRole("button", { name: "檢查", exact: true }).click();
      const result = page.getByTestId("writing-workspace").getByRole("status");
      await expect(result).toBeInViewport({ ratio: 1 });
      await expect(
        page.getByRole("button", { name: "下一句" }),
      ).toBeInViewport();
    });

    test("the chat room fills the screen when it starts (D198)", async ({
      page,
    }) => {
      const id = `e2e-room-${device.replace(/\W+/g, "-").toLowerCase()}`;
      await signInWithEmail(page, id, `${id}@example.com`);
      await page.goto("/writing/chat");
      await page.getByRole("button", { name: "開始聊天" }).click();
      const room = page.getByTestId("chat-room");
      await expect(room).toBeVisible();
      const height = page.viewportSize()!.height;
      await expect
        .poll(async () => (await room.boundingBox())?.height ?? 0)
        .toBeGreaterThan(height * 0.9);
      await expect(
        page.getByRole("textbox", { name: /傳訊息給/ }),
      ).toBeInViewport();
    });
  });
}
