import AxeBuilder from "@axe-core/playwright";
import { appendFileSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import type { Browser, Page } from "@playwright/test";
import mock from "../e2e/mock-supabase/practices.json";
import { USAGE_NOTICE_COOKIE } from "../lib/notices";
import {
  setToday,
  signInAsAdmin,
  signInAsAuthor,
  signInAsLearner,
  signInAsPaid,
  test,
} from "../e2e/fixtures";

/**
 * The QA sweep (docs/qa-log.md): opens every page in every combination of
 * width, color scheme, and interface language, and writes what it detects
 * to qa-results/round-N/findings.jsonl, one finding per line. `npm run
 * qa:summary` groups them; Claude reviews, fixes, and runs the next round.
 */
const ROUND = process.env.QA_ROUND ?? "1";
const LIVE = !!process.env.QA_BASE_URL;
// The E2E server's port (E2E_PORT, as in playwright.config.ts), so a sweep
// in a second checkout scans its own server, not port 3200's.
const BASE_URL =
  process.env.QA_BASE_URL ?? `http://localhost:${process.env.E2E_PORT ?? 3200}`;
const OUT = join(process.cwd(), "qa-results", `round-${ROUND}`);
const FINDINGS = join(OUT, "findings.jsonl");

const WIDTHS = [360, 375, 414, 768, 1280] as const;
const SCHEMES = ["light", "dark"] as const;
const LOCALES = ["zh-Hant", "en"] as const;
/** Phones (touch) need 44 px targets; larger screens WCAG 2.5.8's 24 px. */
const PHONE_MAX = 414;
/** Slower than this to load (the E2E build on this machine) is a finding. */
const SLOW_MS = 3000;

/**
 * Who looks (four kinds of visitor): signed out, a free learner with no
 * materials yet, the author (free, with materials), a paying learner,
 * and an admin.
 */
type Role = "none" | "learner" | "author" | "admin" | "paid";
/** Something to do on the page before checking it (an open panel, a step). */
type Step = (page: Page) => Promise<void>;
const ready = mock.ready.id;
/** Someone else's shared practice: a preview when signed out (D106). */
const shared = mock.shared.id;
const PAGES: { path: string; role: Role; state?: string; then?: Step }[] = [
  ...[
    "/",
    "/explore",
    "/level-test",
    "/learn",
    "/learn/study-abroad",
    "/learn/classics",
    "/learn/school",
    "/blog",
    "/blog/toeic-listening",
    "/faq",
    "/pricing",
    "/refund",
    "/terms",
    "/privacy",
    "/credits",
    "/feedback",
    "/status",
    "/maintenance",
    "/beta",
    "/videos/sintel",
    "/videos/sintel/day/1",
    "/videos/sintel/handout",
    "/videos/sintel/listen",
    "/videos/sintel/quiz",
    "/stats",
    "/practices",
    "/offline",
    "/checkout/failed",
    "/login",
    "/pricing/classroom",
    "/classroom/join/ABCD2345",
    // WritingLoop (D187).
    "/writing",
    "/writing/daily-perfect-weekend",
    "/writing/daily-perfect-weekend/day/1",
    "/writing/daily-perfect-weekend/day/2",
    "/writing/toeic-email-software-training",
    "/writing/cap-a-helpful-classmate/day/1",
    "/writing/diary-rainy-day-at-home/day/1",
    "/writing/notebook",
    "/writing/review",
    "/writing/settings",
    "/writing/daily-perfect-weekend/day/30",
    "/writing/new",
    "/writing/chat",
    "/writing/stats",
    ...(LIVE ? [] : [`/videos/p-${shared}`]),
    "/no-such-page",
  ].map((path) => ({ path, role: "none" as const })),
  ...(LIVE
    ? []
    : [
        ...[
          "/",
          "/practices",
          "/stats",
          "/materials",
          "/materials/new",
          "/account",
          "/account/usage",
          "/review",
          `/videos/p-${ready}`,
          `/videos/p-${ready}/day/1`,
          `/videos/p-${ready}/day/2`,
          `/materials/${ready}/edit`,
          "/classroom",
          "/writing",
          "/writing/daily-perfect-weekend/day/1",
          "/writing/stats",
        ].map((path) => ({ path, role: "author" as const })),
        ...[
          "/",
          "/materials",
          "/materials/new",
          "/pricing",
          "/review",
          "/stats",
          "/account",
          "/account/usage",
        ].map((path) => ({ path, role: "learner" as const })),
        ...["/", "/materials/new", "/pricing", "/stats"].map((path) => ({
          path,
          role: "paid" as const,
        })),
        ...[
          "/admin",
          "/admin/usage",
          "/admin/official",
          "/admin/revenue",
          "/admin/users",
          "/admin/beta",
          "/admin/beta-test",
          "/admin/ops",
          "/admin/abuse",
          "/admin/materials",
          "/admin/reports",
          "/admin/errors",
          "/admin/events",
          "/admin/feedback",
          "/admin/audit",
          "/admin/sentences",
          "/admin/interest",
          "/admin/forecast",
          "/admin/price-experiments",
          "/admin/retention",
          "/admin/fixes",
          "/admin/docs",
          "/admin/docs?doc=user&lang=en",
          "/classroom",
        ].map((path) => ({ path, role: "admin" as const })),
        // States behind a click: forms past their first step.
        // An admin: the author's one-practice trial is used up (D72), so
        // their create page has no form to open.
        {
          path: "/materials/new",
          role: "admin" as const,
          state: "ai-panel",
          then: async (page: Page) => {
            await page.getByText(/^(AI 生成|Write with AI)$/).click();
          },
        },
        // The calendar's practice-time rings and legend (D181): a day at
        // every ring, the whole month shown.
        {
          path: "/",
          role: "author" as const,
          state: "practice-time",
          then: async (page: Page) => {
            const minutes = [14, 15, 30, 72, 120, 200];
            await page.evaluate((list) => {
              const days: Record<string, unknown> = {};
              list.forEach((m, i) => {
                days[`2026-11-${String(i + 2).padStart(2, "0")}`] = {
                  official: true,
                  retries: [],
                  tasks: [{ videoId: "sintel", week: 1, day: 1 }],
                  time: { phone: { sintel: m * 60 } },
                };
              });
              localStorage.setItem("ll-activity:v1", JSON.stringify({ days }));
            }, minutes);
            await page.reload();
            await page
              .getByRole("button", { name: /^(展開整月|Show the month)$/ })
              .click({ timeout: 5_000 })
              .catch(() => {});
          },
        },
        // YouTube links are paused (D131); the upload panel took its
        // place (D130): a real MP3 through to the sentences to check.
        {
          path: "/materials/new",
          role: "paid" as const,
          state: "upload-review",
          then: async (page: Page) => {
            await page.getByText(/^(上傳音檔|Upload audio)$/).click();
            await page
              .getByLabel(/選擇 MP3 或 MP4 檔案|Choose an MP3 or MP4 file/)
              .setInputFiles("tests/fixtures/ai/azure-speech/us-female.mp3");
            await page
              .getByRole("button", {
                name: /讀取並轉成文字|Read and write it down/,
              })
              .click();
            await page
              .getByLabel(/第 1 句英文|Sentence 1 English/)
              .waitFor({ timeout: 20_000 });
          },
        },
        { path: "/videos/sintel", role: "paid" as const },
      ]),
];

type Finding = {
  kind:
    | "overlap"
    | "truncated"
    | "overflow"
    | "smallTarget"
    | "axe"
    | "console"
    | "pageError"
    | "slow"
    | "brokenLink"
    | "status";
  detail: string;
};

/** Layout checks that run inside the page. */
function inspect(minTarget: number) {
  const label = (el: Element) => {
    const text = (
      (el as HTMLElement).innerText ||
      el.getAttribute("aria-label") ||
      el.getAttribute("alt") ||
      ""
    )
      .trim()
      .replace(/\s+/g, " ")
      .slice(0, 40);
    const cls = String(el.getAttribute("class") ?? "")
      .split(" ")
      .slice(0, 3)
      .join(".");
    return `${el.tagName.toLowerCase()}${cls ? "." + cls : ""} "${text}"`;
  };
  const visible = (el: Element) => {
    const r = el.getBoundingClientRect();
    if (r.width <= 2 || r.height <= 2) return false;
    // Inside a closed <details> (other than its summary): not shown.
    const details = el.closest("details:not([open])");
    if (details && !el.closest("summary")) return false;
    for (let e: Element | null = el; e; e = e.parentElement) {
      const s = getComputedStyle(e);
      if (s.visibility === "hidden" || s.opacity === "0") return false;
      if (s.display === "none") return false;
    }
    return true;
  };
  const floating = (el: Element) => {
    for (let e: Element | null = el; e; e = e.parentElement) {
      const s = getComputedStyle(e);
      if (s.position === "fixed" || s.position === "sticky") return true;
      if (e.getAttribute("role") === "tooltip") return true;
    }
    return false;
  };
  const findings: { kind: string; detail: string }[] = [];
  const width = document.documentElement.clientWidth;

  // Overlapping elements: neither contains the other, and they cover a
  // noticeable part of the smaller one.
  const pieces = [
    ...document.querySelectorAll(
      "a[href], button, input:not([type=hidden]), select, textarea, h1, h2, h3, h4, p, img, label, [role=button], th, td > *",
    ),
  ].filter((el) => visible(el) && !floating(el));
  // An inline element that wraps has one box per line; its bounding box
  // would cover the lines' whole width.
  const boxes = pieces.map((el) =>
    getComputedStyle(el).display === "inline"
      ? [...el.getClientRects()]
      : [el.getBoundingClientRect()],
  );
  const overlap = (a: DOMRect, b: DOMRect) => {
    const x = Math.min(a.right, b.right) - Math.max(a.left, b.left);
    const y = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
    if (x <= 1 || y <= 1) return null;
    const smaller = Math.min(a.width * a.height, b.width * b.height);
    return x * y >= 16 && x * y >= 0.15 * smaller ? [x, y] : null;
  };
  for (let i = 0; i < pieces.length; i++) {
    for (let j = i + 1; j < pieces.length; j++) {
      const a = pieces[i];
      const b = pieces[j];
      if (a.contains(b) || b.contains(a)) continue;
      const hit = boxes[i]
        .flatMap((ra) => boxes[j].map((rb) => overlap(ra, rb)))
        .find(Boolean);
      if (hit) {
        findings.push({
          kind: "overlap",
          detail: `${label(a)} × ${label(b)} (${Math.round(hit[0])}×${Math.round(hit[1])})`,
        });
      }
    }
  }

  // Text cut off: clipped horizontally, an ellipsis, or a line clamp.
  for (const el of document.querySelectorAll("main *, header *, footer *")) {
    if (
      !visible(el) ||
      ["INPUT", "TEXTAREA", "SELECT", "svg"].includes(el.tagName)
    )
      continue;
    const s = getComputedStyle(el);
    if (s.overflowX === "auto" || s.overflowX === "scroll") continue;
    const h = el as HTMLElement;
    if (!h.innerText?.trim()) continue;
    const clippedX =
      s.overflowX !== "visible" && h.scrollWidth > h.clientWidth + 1;
    const clamped =
      s.webkitLineClamp !== "none" &&
      s.webkitLineClamp !== "" &&
      h.scrollHeight > h.clientHeight + 1;
    if (clippedX || clamped) {
      findings.push({
        kind: "truncated",
        detail: `${label(el)}${clamped ? " (line clamp)" : ""}`,
      });
    }
  }

  // Wider than the screen.
  if (document.documentElement.scrollWidth > width + 1) {
    const wide = [...document.querySelectorAll("body *")]
      .filter(
        (el) => el.getBoundingClientRect().right > width + 1 && visible(el),
      )
      .filter(
        (el) =>
          !el.parentElement ||
          el.parentElement.getBoundingClientRect().right <= width + 1,
      )
      .slice(0, 3)
      .map(
        (el) =>
          `${label(el)} → ${Math.round(el.getBoundingClientRect().right)}`,
      );
    findings.push({
      kind: "overflow",
      detail: `page ${document.documentElement.scrollWidth}px: ${wide.join("; ")}`,
    });
  }

  // Touch targets.
  for (const el of document.querySelectorAll(
    "a[href], button, input:not([type=hidden]), select, textarea, [role=button]",
  )) {
    if (!visible(el)) continue;
    // Links inside running text are exempt (WCAG 2.5.8).
    if (el.tagName === "A" && el.closest("p, li")) continue;
    const box = (el.closest("label") ?? el).getBoundingClientRect();
    // The calendar's 7 columns can't wrap; 36 px+ is accepted (D88).
    const calendarDay =
      el.closest("#practice-calendar-days") && box.width >= 36;
    if (!calendarDay && (box.width < minTarget || box.height < minTarget)) {
      findings.push({
        kind: "smallTarget",
        detail: `${label(el)} ${Math.round(box.width)}×${Math.round(box.height)}`,
      });
    }
  }

  const links = [...document.querySelectorAll("a[href]")]
    .map((a) => (a as HTMLAnchorElement).href)
    .filter((href) => href.startsWith(location.origin));
  return { findings, links: [...new Set(links)] };
}

async function signIn(page: Page, role: Role) {
  if (role === "author") await signInAsAuthor(page);
  if (role === "learner") await signInAsLearner(page);
  if (role === "admin") await signInAsAdmin(page);
  if (role === "paid") await signInAsPaid(page);
}

async function open(browser: Browser, combo: Combo, role: Role) {
  const phone = combo.width <= PHONE_MAX;
  const context = await browser.newContext({
    viewport: { width: combo.width, height: phone ? 800 : 900 },
    hasTouch: phone,
    isMobile: phone,
    colorScheme: combo.scheme,
    locale: combo.locale === "en" ? "en-US" : "zh-TW",
    timezoneId: "Asia/Taipei",
    baseURL: BASE_URL,
  });
  const host = new URL(BASE_URL).toString();
  // The usage notice dismissed, as a returning visitor would have it.
  await context.addCookies([
    { name: "ll-locale", value: combo.locale, url: host },
    { name: USAGE_NOTICE_COOKIE, value: "1", url: host },
  ]);
  await context.route(
    /youtube(-nocookie)?\.com|ytimg\.com|googlevideo\.com/,
    (route) => route.abort(),
  );
  const page = await context.newPage();
  if (!LIVE) await setToday(page, "2026-11-18");
  await signIn(page, role);
  return { context, page };
}

type Combo = {
  width: (typeof WIDTHS)[number];
  scheme: (typeof SCHEMES)[number];
  locale: (typeof LOCALES)[number];
};
const COMBOS: Combo[] = WIDTHS.flatMap((width) =>
  SCHEMES.flatMap((scheme) =>
    LOCALES.map((locale) => ({ width, scheme, locale })),
  ),
);

// Pages with a step (an open form) take longer for 20 combinations.
test.setTimeout(1_200_000);

for (const { path, role, state, then } of PAGES) {
  const name = state ? `${path}#${state}` : path;
  test(`${role} ${name}`, async ({ browser }) => {
    mkdirSync(OUT, { recursive: true });
    const record = (combo: Combo, finding: Finding) =>
      appendFileSync(
        FINDINGS,
        JSON.stringify({ page: name, role, ...combo, ...finding }) + "\n",
      );
    const linkSet = new Set<string>();

    for (const combo of COMBOS) {
      const { context, page } = await open(browser, combo, role);
      // YouTube is blocked on purpose; the stand-in Supabase refuses writes
      // it doesn't know (401), and the 404 page answers 404.
      const ignore = LIVE
        ? /youtube|ytimg|googlevideo|ERR_FAILED|ERR_BLOCKED/i
        : /youtube|ytimg|googlevideo|ERR_FAILED|ERR_BLOCKED|status of 40[14]/i;
      page.on("console", (message) => {
        if (message.type() === "error" && !ignore.test(message.text())) {
          record(combo, {
            kind: "console",
            detail: message.text().slice(0, 200),
          });
        }
      });
      page.on("pageerror", (error) =>
        record(combo, {
          kind: "pageError",
          detail: error.message.slice(0, 200),
        }),
      );
      const started = Date.now();
      const response = await page
        .goto(path, { waitUntil: "load" })
        .catch(() => null);
      const took = Date.now() - started;
      const expected = path === "/no-such-page" ? 404 : 200;
      if (response && response.status() !== expected) {
        record(combo, { kind: "status", detail: String(response.status()) });
      }
      if (took > SLOW_MS) record(combo, { kind: "slow", detail: `${took} ms` });
      await page.waitForLoadState("networkidle").catch(() => {});
      if (then) {
        await then(page).catch((error: Error) =>
          record(combo, {
            kind: "status",
            detail: `step failed: ${error.message.slice(0, 150)}`,
          }),
        );
      }
      const minTarget = combo.width <= PHONE_MAX ? 44 : 24;
      const { findings, links } = await page.evaluate(inspect, minTarget);
      for (const finding of findings) record(combo, finding as Finding);
      links.forEach((link) => linkSet.add(link));

      // Two screenshots per page for a look by eye.
      const shot =
        (combo.width === 375 &&
          combo.scheme === "light" &&
          combo.locale === "zh-Hant") ||
        (combo.width === 1280 &&
          combo.scheme === "dark" &&
          combo.locale === "en");
      if (shot) {
        const name = `${role}${path.replaceAll("/", "_") || "_"}--${combo.width}-${combo.scheme}-${combo.locale}.png`;
        await page.screenshot({
          path: join(OUT, "shots", name),
          fullPage: true,
        });
      }

      if (combo.width === 375 || combo.width === 1280) {
        const axe = await new AxeBuilder({ page })
          .withTags(["wcag2a", "wcag2aa", "wcag21aa"])
          .exclude("iframe")
          .analyze()
          .catch(() => null);
        for (const v of axe?.violations ?? []) {
          record(combo, {
            kind: "axe",
            detail: `${v.id}: ${v.nodes
              .slice(0, 3)
              .map((n) => n.target.join(" "))
              .join(" | ")}`,
          });
        }
      }
      await context.close();
    }

    // Links on the page (any combination), checked once.
    const { context, page } = await open(browser, COMBOS[0], role);
    const here = new URL(path, "http://x").pathname;
    for (const link of linkSet) {
      if (new URL(link).pathname === here) continue; // e.g. the skip link
      const status = await page.request
        .get(link, { maxRedirects: 5 })
        .then((r) => r.status())
        .catch(() => 0);
      if (status >= 400 || status === 0) {
        appendFileSync(
          FINDINGS,
          JSON.stringify({
            page: path,
            role,
            kind: "brokenLink",
            detail: `${link} → ${status}`,
          }) + "\n",
        );
      }
    }
    await context.close();
  });
}
