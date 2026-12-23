import AxeBuilder from "@axe-core/playwright";
import { expect, signInAsLearner, signInAsPaid, test } from "./fixtures";

const axe = async (page: import("@playwright/test").Page) =>
  (
    await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
      .analyze()
  ).violations.map((v) => v.id);

/**
 * Writing practice text with AI (D81), with the fake provider: a
 * scenario of one's own, and a title that's never changed.
 */
test("a learner's own title is kept exactly, with a scenario of their own", async ({
  page,
}) => {
  await signInAsLearner(page);
  await page.goto("/materials/new");
  await page.getByText("AI 生成").click();
  // The title comes first (D82).
  const title = "  請病假：寫給 Prof. Lee 的訊息  ";
  await page.getByLabel("中文標題").fill(title);
  // A category from the list (one's own is the default, D154).
  await page.getByLabel("類別", { exact: true }).selectOption("campus");
  await page
    .getByLabel("情境", { exact: true })
    .selectOption({ label: "其他（自己描述）" });
  await page
    .getByLabel("想練什麼？（必填）")
    .fill("跟教授請病假並詢問補交作業");
  await page.getByRole("button", { name: "生成文字" }).click();
  // Back on the text form: the title as typed (ends trimmed), editable,
  // and the other language written in the same call (D83).
  await expect(page.getByLabel("中文標題")).toHaveValue(title.trim());
  await expect(page.getByLabel("英文標題")).not.toHaveValue("");
  await expect(page.getByLabel("文字內容")).not.toHaveValue("");
});

test("on a phone, the form reads top to bottom: title, source, what, how", async ({
  page,
}) => {
  await page.setViewportSize({ width: 375, height: 740 });
  await signInAsLearner(page);
  await page.goto("/materials/new");
  await page.getByText("AI 生成").click();
  const top = async (label: string | RegExp) =>
    (await page
      .getByText(label, { exact: typeof label === "string" })
      .first()
      .boundingBox())!.y;
  const order = [
    await top("標題（選填）"),
    await top("文字來源"),
    await top("類別"),
    await top(/想練什麼/),
    await top("程度"),
    await top("形式"),
  ];
  expect([...order].sort((a, b) => a - b)).toEqual(order);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth,
    ),
  ).toBe(false);
});

test("after AI writes and translates, an instruction revises it after a preview, and undo brings it back (D96, D123)", async ({
  page,
}) => {
  await signInAsLearner(page);
  await page.goto("/materials/new");
  await page.getByText("AI 生成").click();
  // A category of one's own first, with the cursor in it; left empty,
  // AI files the text and the review step shows where (D154).
  await expect(page.getByLabel("類別名稱（選填）")).toBeFocused();
  await page.getByRole("button", { name: "生成文字" }).click();
  await expect(page.getByLabel("文字內容")).not.toHaveValue("");
  await page.getByRole("button", { name: "斷句並翻譯" }).click();
  await expect(page.getByLabel("第 1 句英文")).toBeVisible();
  await expect(page.getByLabel("類別", { exact: true })).toHaveValue(
    "daily-life",
  );
  await expect(page.getByText("AI 依內容判斷的類別，可以修改。")).toBeVisible();
  // The review step with AI's category passes WCAG 2.1 AA, on a phone
  // too (the QA sweep can't repeat generation in every combination: the
  // stand-in's daily allowance runs out).
  expect(await axe(page)).toEqual([]);
  await page.setViewportSize({ width: 375, height: 740 });
  expect(await axe(page)).toEqual([]);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth,
    ),
  ).toBe(false);
  await page.setViewportSize({ width: 1280, height: 800 });
  const before = await page.getByLabel(/第 \d+ 句英文/).count();
  expect(before).toBeGreaterThan(2);
  const revise = async (instruction: string) => {
    await page.getByLabel("修改指令").fill(instruction);
    await page.getByRole("button", { name: "修改", exact: true }).click();
  };

  // A style rewrites every sentence and, with the fake, adds one; it's
  // only a preview until "apply".
  await revise("改成恐怖風");
  await expect(page.getByText("預覽修改")).toBeVisible();
  await expect(page.getByLabel(/第 \d+ 句英文/)).toHaveCount(before);
  await page.getByRole("button", { name: "套用" }).click();
  await expect(page.getByText(/已套用/)).toBeVisible();
  await expect(page.getByLabel(/第 \d+ 句英文/)).toHaveCount(before + 1);
  await expect(page.getByLabel("第 1 句英文")).toHaveValue(/in the dark\.$/);

  // Nothing to change, or a blocked instruction, says why.
  await revise("不用改");
  await expect(page.getByText(/AI 判斷不需要修改/)).toBeVisible();
  await revise("過濾");
  await expect(
    page.getByText(/這個指令的內容無法產生，請換個說法/),
  ).toBeVisible();
  await expect(page.getByText(/有 0 句/)).toHaveCount(0);

  await page.getByRole("button", { name: "復原上一步" }).click();
  await expect(page.getByLabel(/第 \d+ 句英文/)).toHaveCount(before);
});

test("a YouTube link and its transcript become timed sentences to review (D97, D270)", async ({
  page,
}) => {
  await signInAsPaid(page);
  await page.goto("/materials/new");
  await page.getByText("YouTube 連結").click();
  await page
    .getByLabel("YouTube 影片連結")
    .fill("https://www.youtube.com/watch?v=ccVideo0001");
  await page.getByRole("button", { name: "讀取影片" }).click();
  await expect(page.getByText("Open Lecture: How Sleep Works")).toBeVisible();
  await expect(page.getByText(/可以設為公開/)).toBeVisible();
  await page
    .getByLabel("字幕記錄（含時間）")
    .fill("0:01\nso how does\n0:03\nsleep work?\n0:05\nLet's find out.");
  await page.getByRole("button", { name: /斷句並翻譯/ }).click();
  await expect(
    page.getByText("so how does sleep work?", { exact: true }),
  ).toBeVisible();
  await expect(page.getByText("0:01–0:04")).toBeVisible();
  await expect(page.getByLabel("第 2 句中文")).not.toHaveValue("");
});

test("on the free plan, YouTube practices are a paid feature (D97)", async ({
  page,
}) => {
  await signInAsLearner(page);
  await page.goto("/materials/new");
  await page.getByText("YouTube 連結").click();
  await expect(page.getByLabel("YouTube 影片連結")).toHaveCount(0);
  await expect(page.getByRole("link", { name: /看方案/ })).toHaveAttribute(
    "href",
    "/pricing?from=youtube",
  );
});

test("an MP3 becomes timed sentences to check, its sound made in the browser (D130)", async ({
  page,
}) => {
  await signInAsPaid(page);
  await page.goto("/materials/new");
  await page.getByText("上傳音檔").click();
  // A real MP3 ("Nice to meet you."): decoded, compressed, and uploaded by
  // the browser; written down by the fake speech to text.
  await page
    .getByLabel("選擇 MP3 或 MP4 檔案")
    .setInputFiles("tests/fixtures/ai/azure-speech/us-female.mp3");
  await page.getByRole("button", { name: /讀取並轉成文字/ }).click();
  const first = page.getByLabel("第 1 句英文");
  await expect(first).toHaveValue(
    /Thanks for joining|how sleep works|seven to nine|in the brain/,
    { timeout: 20_000 },
  );
  await expect(page.getByLabel("第 1 句開始時間")).toHaveValue(/^0:0\d\.\d$/);
  await page.getByRole("button", { name: "翻譯" }).click();
  await expect(page.getByLabel("第 1 句中文")).not.toHaveValue("");
  await expect(page.getByRole("button", { name: "建立練習" })).toBeEnabled();
  await expect(page.getByText(/建立後預設為私人/)).toBeVisible();
});

test("on the free plan, uploading recordings is a Plus feature (D130)", async ({
  page,
}) => {
  await signInAsLearner(page);
  await page.goto("/materials/new");
  await page.getByText("上傳音檔").click();
  await expect(page.getByLabel("選擇 MP3 或 MP4 檔案")).toHaveCount(0);
  await expect(page.getByRole("link", { name: /看方案/ })).toHaveAttribute(
    "href",
    "/pricing?from=upload",
  );
});
