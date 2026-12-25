import { expect, signInAsPaid, test } from "./fixtures";

/**
 * The app in Android's share menu (D282): a YouTube video shared to
 * ListenLoop opens its practice, or making one; anything else says why.
 */
test("a shared library video opens its practice", async ({ page }) => {
  await page.goto(
    `/share?text=${encodeURIComponent("Black holes https://youtu.be/9G5hE_tJIpA?si=x")}`,
  );
  await expect(page).toHaveURL(/\/videos\/nasa-field-guide-to-black-holes$/);
  await expect(
    page.getByRole("heading", { level: 1, name: /Black Holes/ }),
  ).toBeVisible();
});

test("a share with no YouTube link says how to share a video", async ({
  page,
}) => {
  await page.goto("/share?text=Hello%20there");
  await expect(
    page.getByText(/分享的內容裡沒有 YouTube 影片連結/),
  ).toBeVisible();
});

test("a new video, signed out: sign in, then come back to it", async ({
  page,
}) => {
  // (A youtube.com address anywhere in the URL is blocked in tests.)
  await page.goto("/share?text=https%3A%2F%2Fyoutu.be%2FccVideo0001");
  await expect(page.getByText(/登入後可以用它建立一份/)).toBeVisible();
  await expect(
    page.getByRole("main").getByRole("link", { name: "登入" }),
  ).toHaveAttribute("href", "/login?next=%2Fshare%3Fv%3DccVideo0001");
});

test("a new video, on a plan that makes them: the create form, looked up", async ({
  page,
}) => {
  await signInAsPaid(page);
  await page.goto("/share?text=https%3A%2F%2Fyoutu.be%2FccVideo0001");
  await expect(page).toHaveURL(
    /\/materials\/new\?from=share&youtube=ccVideo0001/,
  );
  await expect(page.getByText("Open Lecture: How Sleep Works")).toBeVisible();
});
