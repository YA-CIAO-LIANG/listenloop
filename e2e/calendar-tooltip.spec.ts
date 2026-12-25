import type { Locator, Page } from "@playwright/test";
import { expect, setToday, signInWithEmail, test } from "./fixtures";

/**
 * A calendar day's hover tooltip stays inside a narrow window (D296): on
 * the rightmost day of a 400px window, centring it would cut it off.
 */
const WIDTH = 400;

/** Hovers the rightmost day of the first week shown and checks its tip. */
async function rightmostTipFits(page: Page, calendar: Locator) {
  const day = calendar
    .locator("tbody tr")
    .filter({ visible: true })
    .first()
    .locator("td")
    .last()
    .getByRole("button");
  await day.hover();
  const tip = page.getByRole("tooltip");
  await expect(tip).toBeVisible();
  const box = await tip.boundingBox();
  expect(box).not.toBeNull();
  expect(box!.x).toBeGreaterThanOrEqual(0);
  expect(box!.x + box!.width).toBeLessThanOrEqual(WIDTH);
}

test("calendar tooltips stay on screen at 400px (D296)", async ({ page }) => {
  await page.setViewportSize({ width: WIDTH, height: 900 });
  await setToday(page, "2026-11-18");
  await signInWithEmail(page, "e2e-cal-tip", "cal-tip@example.com");

  await page.goto("/");
  await rightmostTipFits(page, page.getByTestId("practice-calendar"));

  await page.goto("/writing");
  await rightmostTipFits(page, page.getByTestId("writing-calendar"));
});
