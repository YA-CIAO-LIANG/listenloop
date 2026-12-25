import en from "@/messages/en.json";
import zh from "@/messages/zh-Hant.json";
import { describe, expect, it, vi } from "vitest";
import {
  dueReminderDay,
  isReminderTime,
  isTimeZone,
  localClock,
  REMINDER_WINDOW_MINUTES,
  reminderMessage,
  reminderStreak,
} from "@/lib/reminders";

vi.mock("@/auth/session", () => ({
  getSignedInUser: async () => ({ id: "u1" }),
}));
const upsert = vi.fn(async () => ({ error: null }));
vi.mock("@/auth/server", () => ({
  getServerSupabase: async () => ({ from: () => ({ upsert }) }),
}));
const { saveReminder } = await import("@/app/account/reminder-actions");

/** Practice reminders (D111). */
const taipei = { time_zone: "Asia/Taipei", last_sent_on: null };
// 2026-11-11 20:10 in Taipei (UTC+8).
const at2010 = new Date("2026-11-11T12:10:00Z");

describe("when a reminder is due", () => {
  it("is due from its time, in its own time zone, for an hour", () => {
    expect(dueReminderDay({ ...taipei, remind_at: "20:00" }, at2010)).toBe(
      "2026-11-11",
    );
    expect(
      dueReminderDay({ ...taipei, remind_at: "20:30" }, at2010),
    ).toBeNull();
    expect(
      dueReminderDay(
        { ...taipei, remind_at: "19:00" },
        new Date(at2010.getTime() + 0),
      ),
    ).toBeNull(); // 70 minutes late: past the window
    expect(REMINDER_WINDOW_MINUTES).toBe(60);
  });

  it("goes once a day", () => {
    expect(
      dueReminderDay(
        { ...taipei, remind_at: "20:00", last_sent_on: "2026-11-11" },
        at2010,
      ),
    ).toBeNull();
    expect(
      dueReminderDay(
        { ...taipei, remind_at: "20:00", last_sent_on: "2026-11-10" },
        at2010,
      ),
    ).toBe("2026-11-11");
  });

  it("uses the learner's own date across midnight UTC", () => {
    // 07:30 in Taipei is 23:30 the day before in UTC.
    const morning = new Date("2026-11-10T23:30:00Z");
    expect(localClock(morning, "Asia/Taipei")).toEqual({
      date: "2026-11-11",
      minutes: 7 * 60 + 30,
    });
    expect(dueReminderDay({ ...taipei, remind_at: "07:15" }, morning)).toBe(
      "2026-11-11",
    );
    expect(
      dueReminderDay(
        {
          remind_at: "15:30",
          time_zone: "America/New_York",
          last_sent_on: null,
        },
        new Date("2026-11-11T20:40:00Z"),
      ),
    ).toBe("2026-11-11");
  });

  it("ignores broken rows", () => {
    expect(
      dueReminderDay({ ...taipei, remind_at: "25:00" }, at2010),
    ).toBeNull();
    expect(
      dueReminderDay(
        { remind_at: "20:00", time_zone: "Mars/Base", last_sent_on: null },
        at2010,
      ),
    ).toBeNull();
  });
});

describe("checking input", () => {
  it("accepts 24-hour times and real time zones", () => {
    expect(isReminderTime("07:05")).toBe(true);
    expect(isReminderTime("7:05")).toBe(false);
    expect(isTimeZone("Asia/Taipei")).toBe(true);
    expect(isTimeZone("Nowhere/Land")).toBe(false);
  });

  it("encourages, changing its words from day to day (D310)", () => {
    const texts = zh.reminders.push;
    const plain = { streak: 0, comeback: false };
    const bodies = new Set(
      [
        "2026-12-01",
        "2026-12-02",
        "2026-12-03",
        "2026-12-04",
        "2026-12-05",
      ].map((day) => reminderMessage(texts, { day, ...plain }).body),
    );
    expect(bodies.size).toBeGreaterThan(1);
    for (const body of bodies) expect(texts.bodies).toContain(body);
    // The same day always says the same thing.
    expect(reminderMessage(texts, { day: "2026-12-01", ...plain })).toEqual(
      reminderMessage(texts, { day: "2026-12-01", ...plain }),
    );
    expect(
      reminderMessage(en.reminders.push, { day: "2026-12-01", ...plain }).url,
    ).toBe("/");
  });

  it("names the streak, or welcomes the learner back (D310)", () => {
    const texts = zh.reminders.push;
    const streak = reminderMessage(texts, {
      day: "2026-12-10",
      streak: 4,
      comeback: false,
    });
    expect(streak.body).toContain("4 天");
    expect(streak.body).not.toContain("{n}");
    const back = reminderMessage(texts, {
      day: "2026-12-10",
      streak: 0,
      comeback: true,
    });
    expect(texts.comebackBodies).toContain(back.body);
  });

  it("counts the days in a row up to yesterday", () => {
    const days = {
      "2026-12-07": { official: true },
      "2026-12-08": { official: true },
      "2026-12-09": { official: true },
      "2026-12-03": { official: true },
    };
    expect(reminderStreak(days, "2026-12-10")).toEqual({
      streak: 3,
      comeback: false,
    });
    expect(reminderStreak(days, "2026-12-12")).toEqual({
      streak: 0,
      comeback: true,
    });
    expect(reminderStreak(undefined, "2026-12-12")).toEqual({
      streak: 0,
      comeback: false,
    });
    // Across a month's end.
    expect(
      reminderStreak({ "2026-11-30": { official: true } }, "2026-12-01"),
    ).toEqual({ streak: 1, comeback: false });
  });

  it("saves only a real push subscription", async () => {
    const good = {
      subscription: {
        endpoint: "https://push.example.com/abc",
        keys: { p256dh: "key", auth: "secret" },
      },
      time: "20:00",
      timeZone: "Asia/Taipei",
      locale: "en",
    };
    expect(await saveReminder(good)).toEqual({ ok: true });
    expect(upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        endpoint: "https://push.example.com/abc",
        user_id: "u1",
        remind_at: "20:00",
        locale: "en",
      }),
    );
    upsert.mockClear();
    for (const bad of [
      { ...good, subscription: { endpoint: "http://insecure", keys: {} } },
      { ...good, time: "8pm" },
      { ...good, timeZone: "Nowhere/Land" },
    ]) {
      expect(await saveReminder(bad)).toEqual({ ok: false });
    }
    expect(upsert).not.toHaveBeenCalled();
  });
});
