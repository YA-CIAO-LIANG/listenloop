import {
  expect,
  setToday,
  signInAsAuthor,
  signInAsLearner,
  test,
} from "./fixtures";

/**
 * Signing out and in as someone else leaves nothing of the first
 * account on the device: no wallpaper, accent, filters, progress,
 * review list, or writing (diaries, chats, settings, removed progress;
 * D138, D196–D201, D224).
 */
test("after signing out, the next account sees none of the last one's things", async ({
  page,
}) => {
  // Two accounts and seven pages: more than the default 30 s on a busy
  // machine.
  test.slow();
  await setToday(page, "2026-11-01");
  await signInAsAuthor(page);
  await page.goto("/");
  await page.evaluate(() => {
    localStorage.setItem("ll-background", "ocean");
    localStorage.setItem("ll-accent", "teal");
    localStorage.setItem("ll-library-default:v1", "level=advanced");
    localStorage.setItem("ll-hands-free:v1", "off");
    const at = "2026-10-31T10:00:00.000Z";
    localStorage.setItem(
      "ll-writing-custom:v1",
      JSON.stringify({
        prompts: [
          {
            id: "c-secretdiary1",
            kind: "diary",
            title: "Secret diary",
            task: "",
            createdAt: at,
            updatedAt: at,
          },
        ],
      }),
    );
    localStorage.setItem("ll-writing-chats:v1", JSON.stringify({ chats: [] }));
    localStorage.setItem("ll-writing-log:v1", JSON.stringify({ entries: [] }));
    localStorage.setItem("ll-writing-settings:v1", JSON.stringify({}));
    // Removed progress (D224): carried over, it would delete the next
    // account's own progress of this prompt at its first sync.
    localStorage.setItem(
      "ll-writing-removed:v1",
      JSON.stringify({ "c-secretdiary1": at }),
    );
    localStorage.setItem(
      "ll-progress:v1:sintel",
      JSON.stringify({
        videoId: "sintel",
        week: 1,
        startedAt: "2026-10-31",
        days: { "1": { done: true, date: "2026-10-31", score: 0.5 } },
        status: "in-progress",
        history: [],
      }),
    );
  });
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("data-bg", "ocean");

  await page.getByRole("button", { name: "帳號" }).click();
  await page.getByRole("button", { name: "登出" }).click();
  await expect(page.getByRole("link", { name: "登入" }).first()).toBeVisible();
  await expect(page.locator("html")).not.toHaveAttribute("data-bg", /.+/);
  const left = await page.evaluate(() =>
    Object.keys(localStorage).filter(
      (key) =>
        key.startsWith("ll-progress") ||
        [
          "ll-background",
          "ll-accent",
          "ll-library-default:v1",
          "ll-hands-free:v1",
          "ll-activity:v1",
          "ll-account:v1",
        ].includes(key) ||
        // Every writing key is the account's; only the library's filter
        // (a device preference, D234) stays.
        (key.startsWith("ll-writing") && key !== "ll-writing-filter:v1"),
    ),
  );
  expect(left).toEqual([]);

  // Someone else signs in on the same browser.
  await signInAsLearner(page);
  await page.goto("/");
  await expect(page.locator("html")).not.toHaveAttribute("data-bg", /.+/);
  await expect(page.locator("html")).not.toHaveAttribute("data-accent", /.+/);
  await page.goto("/practices");
  await expect(page.getByText("Sintel")).toHaveCount(0);
  // The first account's diary never joins the second's writing.
  await page.goto("/writing");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  expect(
    await page.evaluate(
      () => localStorage.getItem("ll-writing-custom:v1") ?? "",
    ),
  ).not.toContain("Secret diary");
  await expect(page.getByText("Secret diary")).toHaveCount(0);
  // Nor on the writing progress and my prompts pages (D224, D225).
  for (const path of ["/writing/progress", "/writing/mine"]) {
    await page.goto(path);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await expect(page.getByText("Secret diary")).toHaveCount(0);
  }
  expect(
    await page.evaluate(
      () => localStorage.getItem("ll-writing-removed:v1") ?? "",
    ),
  ).not.toContain("c-secretdiary1");
});
