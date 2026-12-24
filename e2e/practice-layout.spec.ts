import mock from "./mock-supabase/practices.json";
import { expect, signInAsAuthor, test } from "./fixtures";

/**
 * Where the practice buttons are (D124): the main action on the right,
 * in the same place for every sentence; on phones in a bar fixed to the
 * bottom of the screen.
 */
const id = `p-${mock.ready.id}`;

test("on a phone, Submit and Next sit in the same bottom bar for every sentence", async ({
  page,
}) => {
  await page.setViewportSize({ width: 375, height: 740 });
  await signInAsAuthor(page);
  await page.goto(`/videos/${id}/day/1`);
  const input = page.getByRole("textbox");
  // Manual mode by default (D271): Submit waits in the main place.
  const start = page.getByRole("button", { name: "送出" });
  await expect(start).toBeVisible();
  const first = await start.boundingBox();
  // In the bottom bar, on the right, where the thumb is.
  expect(first!.y + first!.height).toBeGreaterThan(740 - 80);
  expect(first!.x + first!.width).toBeGreaterThan(375 - 40);

  await input.fill("The station is on the left.");
  await input.press("Enter");
  const next = await page.getByRole("button", { name: "下一句" }).boundingBox();
  expect(next!.y).toBeCloseTo(first!.y, 0);
  expect(next!.x + next!.width).toBeCloseTo(first!.x + first!.width, 0);
  await page.getByRole("button", { name: "下一句" }).click();
  await input.fill("The");
  const again = await page.getByRole("button", { name: "送出" }).boundingBox();
  expect(again!.y).toBeCloseTo(first!.y, 0);
  // The bar never hides the last line of the page.
  await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
  await expect(page.getByRole("contentinfo")).toBeInViewport();
});

test("on a phone, the on-screen keyboard doesn't push the answer box under the bottom bar", async ({
  page,
}) => {
  await page.setViewportSize({ width: 375, height: 740 });
  await page.route(/youtube|ytimg/, (route) => route.abort());
  await page.goto("/videos/sintel/day/1");
  const input = page.getByRole("textbox");
  await input.click();
  // The keyboard opens: the visible area shrinks to about half the screen
  // and the browser scrolls the focused box into view.
  await page.setViewportSize({ width: 375, height: 400 });
  await page.keyboard.type("hi");
  const bar = page.locator("[data-practice-primary]");
  await expect(async () => {
    const box = (await input.boundingBox())!;
    const top = (await bar.boundingBox())!.y;
    expect(box.y).toBeGreaterThanOrEqual(0);
    expect(box.y + box.height).toBeLessThanOrEqual(top);
  }).toPass();
  await expect(page.getByRole("button", { name: "送出" })).toBeInViewport();
});

test("on a laptop, the main button is on the right, below the answer, and doesn't move", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await signInAsAuthor(page);
  await page.goto(`/videos/${id}/day/1`);
  const input = page.getByRole("textbox");
  const box = await input.boundingBox();
  const submit = await page.getByRole("button", { name: "送出" }).boundingBox();
  expect(submit!.y).toBeGreaterThan(box!.y + box!.height);
  expect(submit!.x + submit!.width).toBeCloseTo(box!.x + box!.width, 0);

  await input.fill("The station is on the left.");
  await input.press("Enter");
  const next = await page.getByRole("button", { name: "下一句" }).boundingBox();
  expect(next!.x + next!.width).toBeCloseTo(submit!.x + submit!.width, 0);
  expect(next!.y).toBeCloseTo(submit!.y, 0);
  // Reporting is a visible button at the top of the notes.
  const report = page.getByRole("button", { name: "回報這句的問題" });
  await expect(report).toBeVisible();
  const notes = await page
    .getByRole("region", { name: "這句的講解" })
    .boundingBox();
  const reportBox = await report.boundingBox();
  expect(reportBox!.y).toBeLessThan(notes!.y + 80);
});

test("dictation is manual by default; auto mode moves on by itself and is remembered (D271)", async ({
  page,
}) => {
  await signInAsAuthor(page);
  await page.goto(`/videos/${id}/day/1`);
  const input = page.getByRole("textbox");
  // Manual: no Start button, and the result waits for "Next".
  await expect(page.getByRole("button", { name: "送出" })).toBeVisible();
  await expect(page.getByRole("button", { name: "開始練習" })).toHaveCount(0);
  const toggle = page.getByRole("checkbox", { name: /聽寫自動模式/ });
  await expect(toggle).not.toBeChecked();
  await input.fill("The station is on the left.");
  await input.press("Enter");
  await page.waitForTimeout(3500);
  await expect(page.getByText("第 1 / 2 句")).toBeVisible();
  await page.getByRole("button", { name: "下一句" }).click();
  await expect(page.getByText("第 2 / 2 句")).toBeVisible();

  // Auto mode, remembered on this device.
  await toggle.check();
  await page.reload();
  await expect(page.getByText(/按「開始練習」後自動播放/)).toBeVisible();
  await page.getByRole("button", { name: "開始練習" }).click();
  await expect(page.getByRole("button", { name: "暫停" })).toBeVisible();
  await expect(input).toBeFocused();
  // Retry from the start: answer sentence 1, then wait.
  await expect(page.getByText("第 2 / 2 句")).toBeVisible();
  await input.fill("Turn right at the bank.");
  await input.press("Enter");
  // The last sentence never jumps to the results by itself.
  await page.waitForTimeout(3500);
  await expect(page.getByRole("button", { name: "查看結果" })).toBeVisible();
});

test("dictation auto mode advances to the next sentence after a short pause (D271)", async ({
  page,
}) => {
  await page.addInitScript(() =>
    localStorage.setItem("ll-dictation-auto:v1", "on"),
  );
  await signInAsAuthor(page);
  await page.goto(`/videos/${id}/day/1`);
  await page.getByRole("button", { name: "開始練習" }).click();
  const input = page.getByRole("textbox");
  await input.fill("The station is on the left.");
  await input.press("Enter");
  await expect(page.getByText("馬上進下一句…")).toBeVisible();
  await expect(page.getByText("第 2 / 2 句")).toBeVisible({ timeout: 6000 });
  await expect(input).toBeFocused();
});

for (const path of [
  "/videos/sintel/day/1",
  "/videos/sintel/day/2",
  "/writing/daily-perfect-weekend/day/1",
  "/writing/daily-perfect-weekend/day/2",
]) {
  test(`on a phone, ${path} doesn't jump while it loads (CLS < 0.1)`, async ({
    page,
  }) => {
    // The placeholder stays until the practice's code and progress are in;
    // the page is a screen tall, so the footer never jumps (D239). Day 2
    // is locked here: its short message mustn't pull the footer up.
    await page.setViewportSize({ width: 412, height: 839 });
    await page.route(/youtube|ytimg/, (route) => route.abort());
    await page.addInitScript(() => {
      const shifts: number[] = [];
      (window as unknown as { shifts: number[] }).shifts = shifts;
      new PerformanceObserver((list) => {
        for (const entry of list.getEntries() as unknown as {
          value: number;
          hadRecentInput: boolean;
        }[]) {
          if (!entry.hadRecentInput) shifts.push(entry.value);
        }
      }).observe({ type: "layout-shift", buffered: true });
    });
    await page.goto(path);
    await page.waitForLoadState("networkidle");
    await page.waitForTimeout(1000);
    const total = await page.evaluate(() =>
      (window as unknown as { shifts: number[] }).shifts.reduce(
        (sum, value) => sum + value,
        0,
      ),
    );
    expect(total).toBeLessThan(0.1);
  });
}
