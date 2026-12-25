/**
 * Practice reminders (D111): a push notification once a day at the time
 * the learner chose, in their time zone, unless they've already practiced
 * that day. Pure logic, shared by the settings and the reminder job
 * (scripts/send-reminders.mts, run every 15 minutes by GitHub Actions).
 * No imports, so the job can run it with plain Node.
 */
export const DEFAULT_REMINDER_TIME = "20:00";

/** A reminder is sent at its time or up to this long after (job delays). */
export const REMINDER_WINDOW_MINUTES = 60;

export const REMINDER_LOCALES = ["zh-Hant", "en"] as const;
export type ReminderLocale = (typeof REMINDER_LOCALES)[number];

/** "HH:MM", 24-hour. */
export const isReminderTime = (value: unknown): value is string =>
  typeof value === "string" && /^([01]\d|2[0-3]):[0-5]\d$/.test(value);

/** Whether the browser's time zone name is one this runtime knows. */
export function isTimeZone(value: unknown): value is string {
  if (typeof value !== "string" || value.length === 0 || value.length > 64) {
    return false;
  }
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: value });
    return true;
  } catch {
    return false;
  }
}

/** The date ("YYYY-MM-DD") and minutes since midnight in `timeZone`. */
export function localClock(
  now: Date,
  timeZone: string,
): { date: string; minutes: number } {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-US", {
      timeZone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    })
      .formatToParts(now)
      .map((part) => [part.type, part.value]),
  );
  return {
    date: `${parts.year}-${parts.month}-${parts.day}`,
    minutes: Number(parts.hour) * 60 + Number(parts.minute),
  };
}

const toMinutes = (time: string) =>
  Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5));

export type ReminderRow = {
  remind_at: string;
  time_zone: string;
  last_sent_on: string | null;
};

/**
 * Whether a reminder should go out now: its time has come today (within
 * REMINDER_WINDOW_MINUTES) and it hasn't been sent today. Returns that
 * local day, to note as sent, or null.
 */
export function dueReminderDay(
  reminder: ReminderRow,
  now: Date,
  window = REMINDER_WINDOW_MINUTES,
): string | null {
  if (!isReminderTime(reminder.remind_at) || !isTimeZone(reminder.time_zone)) {
    return null;
  }
  const { date, minutes } = localClock(now, reminder.time_zone);
  const at = toMinutes(reminder.remind_at);
  if (minutes < at || minutes >= at + window) return null;
  return reminder.last_sent_on === date ? null : date;
}

/** The notification, in the learner's interface language. */
/** The reminder's words (messages/*.json, `reminders.push`, D310). */
export type ReminderTexts = {
  titles: readonly string[];
  bodies: readonly string[];
  /** For a streak of 2 days or more; `{n}` is the number of days. */
  streakBodies: readonly string[];
  /** For someone who practiced before but not yesterday. */
  comebackBodies: readonly string[];
};

type PracticeDays = Record<string, { official?: boolean }> | undefined;

/** `day` (YYYY-MM-DD) moved by `by` calendar days. */
function shiftDay(day: string, by: number): string {
  const date = new Date(`${day}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + by);
  return date.toISOString().slice(0, 10);
}

/**
 * The days in a row up to yesterday with an official task, and whether
 * the learner is coming back (practiced before, but not yesterday).
 */
export function reminderStreak(
  days: PracticeDays,
  today: string,
): { streak: number; comeback: boolean } {
  let streak = 0;
  for (let day = shiftDay(today, -1); days?.[day]?.official;) {
    streak += 1;
    day = shiftDay(day, -1);
  }
  const before = Object.entries(days ?? {}).some(
    ([day, value]) => day < today && value?.official,
  );
  return { streak, comeback: streak === 0 && before };
}

/** The same choice all day, a different one most days (no randomness). */
function pick<T>(list: readonly T[], day: string, salt: number): T {
  let hash = salt;
  for (const c of day) hash = (hash * 31 + c.charCodeAt(0)) >>> 0;
  return list[hash % list.length];
}

/**
 * Today's encouraging reminder (D310): a rotating title and line, the
 * streak when there is one (2 days or more), or a welcome back after a
 * break.
 */
export function reminderMessage(
  texts: ReminderTexts,
  { day, streak, comeback }: { day: string; streak: number; comeback: boolean },
): { title: string; body: string; url: string } {
  const body =
    streak >= 2
      ? pick(texts.streakBodies, day, 7).replaceAll("{n}", String(streak))
      : comeback
        ? pick(texts.comebackBodies, day, 11)
        : pick(texts.bodies, day, 13);
  return { title: pick(texts.titles, day, 3), body, url: "/" };
}
