import type { Page } from "@playwright/test";
import { expect, setToday, test } from "./fixtures";

test("the video page shows the pass rules, with the defaults (D92)", async ({
  page,
}) => {
  await page.goto("/videos/sintel");
  await expect(page.getByRole("heading", { name: "通關條件" })).toBeVisible();
  await expect(page.getByRole("combobox", { name: /第 7 天/ })).toHaveValue(
    "improve",
  );
  await expect(page.getByRole("combobox", { name: /跟讀每句/ })).toHaveValue(
    "0.6",
  );
  // Free plan: locked, with the way to the plans (a fake door, P2).
  await expect(
    page.getByRole("combobox", { name: /聽寫最低正確率/ }),
  ).toBeDisabled();
  await expect(page.getByRole("link", { name: "看方案" })).toHaveAttribute(
    "href",
    "/pricing?from=custom-rules",
  );
});

/** A Sintel practice started 2026-11-01 with its own rules (D92). */
async function practiceWithRules(page: Page, days: Record<string, unknown>) {
  await setToday(page, "2026-11-02");
  await page.addInitScript((days) => {
    localStorage.setItem("ll-hands-free:v1", "off");
    localStorage.setItem(
      "ll-progress:v1:sintel",
      JSON.stringify({
        videoId: "sintel",
        week: 1,
        startedAt: "2026-11-01",
        days,
        status: "in-progress",
        history: [],
        dictation: "both",
        rules: {
          dictationMin: 0.7,
          shadowingMin: 0.8,
          day7: { kind: "score", min: 0.9 },
        },
      }),
    );
  }, days);
}

test("practice pages show the practice's own thresholds (D272)", async ({
  page,
}) => {
  await practiceWithRules(page, {});
  await page.goto("/videos/sintel/day/1");
  await expect(page.getByTestId("pass-target")).toContainText(
    "這次要達到 70% 才算完成",
  );
  await expect(
    page.getByRole("link", { name: "調整通關條件" }),
  ).toHaveAttribute("href", "/videos/sintel#pass-rules");
});

test("shadowing shows the custom coverage threshold (D272)", async ({
  page,
}) => {
  await practiceWithRules(page, {
    "1": {
      done: true,
      date: "2026-11-01",
      score: 1,
      answers: Array(15).fill("the"),
    },
  });
  await page.goto("/videos/sintel/day/2");
  await expect(page.getByTestId("pass-target")).toContainText(
    "每句念到 80% 以上算念完",
  );
  // The intro under the practice says the same threshold (D293).
  await expect(
    page.getByText("念出 80% 以上的字就算完成", { exact: false }),
  ).toBeVisible();
});

test("shadowing's intro names the default 60% threshold (D293)", async ({
  page,
}) => {
  await setToday(page, "2026-11-02");
  await page.addInitScript(() => {
    localStorage.setItem("ll-hands-free:v1", "off");
    localStorage.setItem(
      "ll-progress:v1:sintel",
      JSON.stringify({
        videoId: "sintel",
        week: 1,
        startedAt: "2026-11-01",
        days: {
          "1": {
            done: true,
            date: "2026-11-01",
            score: 1,
            answers: Array(15).fill("the"),
          },
        },
        status: "in-progress",
        history: [],
        dictation: "both",
      }),
    );
  });
  await page.goto("/videos/sintel/day/2");
  await expect(
    page.getByText("念出 60% 以上的字就算完成", { exact: false }),
  ).toBeVisible();
  await expect(page.getByText("七成")).toHaveCount(0);
});
