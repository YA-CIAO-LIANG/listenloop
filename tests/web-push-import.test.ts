import { readFileSync } from "node:fs";
import * as webpush from "web-push";
import { describe, expect, it } from "vitest";

// scripts/send-reminders.mts runs only in the scheduled workflow, so a
// broken import there would go unnoticed. web-push 4 dropped its default
// export (ESM, named exports only): keep the namespace import working.
describe("web-push import used by the reminder script", () => {
  it("exposes the functions the script calls", () => {
    expect(typeof webpush.setVapidDetails).toBe("function");
    expect(typeof webpush.sendNotification).toBe("function");
    expect(typeof webpush.WebPushError).toBe("function");
  });

  it("the script uses the namespace import, not a default import", () => {
    const source = readFileSync("scripts/send-reminders.mts", "utf8");
    expect(source).toMatch(/import \* as webpush from "web-push";/);
    expect(source).not.toMatch(/import webpush from "web-push"/);
  });
});
