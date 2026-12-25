import { act, fireEvent, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ShadowingSession } from "@/components/ShadowingSession";
import { toLocalDate } from "@/lib/dates";
import {
  HANDS_FREE_KEY,
  HANDS_FREE_NEXT_MS,
  HANDS_FREE_RETRY_MS,
} from "@/lib/hands-free";
import { SILENCE_MS } from "@/components/speech/useSpeechRecognition";
import type { Progress } from "@/lib/progress";
import { startShadowing, submitShadowing } from "@/lib/shadowing";
import type { ProgressStore } from "@/lib/storage/progress-store";
import type { Video } from "@/lib/videos";
import { renderWithIntl } from "../render";

const playSegment = vi.hoisted(() => vi.fn());
vi.mock("@/components/youtube/useYouTubePlayer", () => ({
  useYouTubePlayer: () => ({
    containerRef: () => {},
    status: "ready",
    error: null,
    isPlaying: false,
    playSegment,
    stop: vi.fn(),
  }),
}));

vi.mock("@/app/videos/shadowing-actions", () => ({
  reportShadowingTrouble: vi.fn(),
}));

vi.mock("@/components/audio/useAudioPlayer", () => ({
  useAudioPlayer: () => ({
    status: "ready",
    error: null,
    isPlaying: false,
    playSentence: vi.fn(),
    stop: vi.fn(),
  }),
}));

/** Stand-in for the browser's SpeechRecognition; tests drive its events. */
class FakeRecognition {
  static last: FakeRecognition | undefined;
  lang = "";
  interimResults = false;
  continuous = false;
  maxAlternatives = 0;
  onresult: ((event: unknown) => void) | null = null;
  onerror: ((event: { error: string }) => void) | null = null;
  onend: (() => void) | null = null;
  constructor() {
    FakeRecognition.last = this;
  }
  start() {}
  stop() {}
  abort() {}
}

const video: Video = {
  id: "test-video",
  youtubeId: "abcdefghijk",
  title: "Test",
  level: "beginner",
  category: "story",
  collection: "blender-open-movies",
  source: "Test",
  attribution: {
    credit: "Test",
    license: "Public Domain",
    licenseUrl: "https://example.com/license",
    sourceUrl: "https://example.com/source",
    transcriptUrl: "https://example.com/transcript",
    changes: "None",
  },
  sentences: [
    { i: 0, start: 1, end: 2, en: "Go home.", zh: "回家。" },
    {
      i: 1,
      start: 3,
      end: 5,
      en: "We moved to the city.",
      zh: "我們搬到城市。",
    },
  ],
  vocab: [],
  grammar: [],
};

// The session stamps the real date, so compare with it.
const today = toLocalDate(new Date());

function memoryStore(initial: Progress | null = null) {
  let saved = initial;
  const store: ProgressStore & { saved: () => Progress | null } = {
    get: vi.fn(async () => saved),
    save: vi.fn(async (progress: Progress) => {
      saved = progress;
    }),
    list: vi.fn(async () => (saved ? [saved] : [])),
    remove: vi.fn(async () => {
      saved = null;
    }),
    saved: () => saved,
  };
  return store;
}

async function renderSession(store = memoryStore(), startInRetry = false) {
  renderWithIntl(
    <ShadowingSession
      video={video}
      day={2}
      title="第 2 天：跟讀"
      store={store}
      startInRetry={startInRetry}
    />,
  );
  await act(async () => {}); // load progress
  return store;
}

const button = (name: string | RegExp) => screen.getByRole("button", { name });

/** Ends the playing segment, as the player does after `end`. */
function finishPlaying() {
  const onEnd = playSegment.mock.lastCall?.[2] as (() => void) | undefined;
  act(() => onEnd?.());
}

/** Says `words`, then stays quiet until the attempt ends. */
function say(words: string) {
  act(() =>
    FakeRecognition.last?.onresult?.({ results: [[{ transcript: words }]] }),
  );
  act(() => vi.advanceTimersByTime(SILENCE_MS));
}

function shadow(words: string) {
  fireEvent.click(
    screen.queryByRole("button", { name: "播放並跟讀" }) ?? button("再試一次"),
  );
  finishPlaying();
  say(words);
}

/** Plays the sentence, then recognition fails with `code`. */
function shadowFails(code: string) {
  fireEvent.click(button("播放並跟讀"));
  finishPlaying();
  act(() => FakeRecognition.last?.onerror?.({ error: code }));
}

beforeEach(() => {
  // These tests drive each step by hand; hands-free has its own (D125).
  localStorage.setItem(HANDS_FREE_KEY, "off");
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
  playSegment.mockClear();
  FakeRecognition.last = undefined;
  (
    window as unknown as { webkitSpeechRecognition: unknown }
  ).webkitSpeechRecognition = FakeRecognition;
});

afterEach(() => {
  vi.useRealTimers();
  delete (window as unknown as { webkitSpeechRecognition?: unknown })
    .webkitSpeechRecognition;
});

describe("ShadowingSession", () => {
  it("starts at sentence 1 with English and its meaning shown, and saves a fresh day", async () => {
    const store = await renderSession();
    expect(screen.getByText("第 1 / 2 句")).toBeDefined();
    expect(screen.getByText(/CC 按鈕關閉/)).toBeDefined();
    expect(screen.getAllByText("Go home.").length).toBeGreaterThan(0);
    // The meaning is right under the sentence, not folded away (D78).
    expect(screen.getByText("回家。").closest("details")).toBeNull();
    expect(store.saved()?.days[2]).toEqual({
      done: false,
      sentences: [
        { done: false, coverage: null },
        { done: false, coverage: null },
      ],
    });
  });

  it("shows the practice's own threshold, with a link to change it (D272)", async () => {
    const start = startShadowing(null, "test-video", 2, 2, "2026-10-25");
    await renderSession(
      memoryStore({
        ...start,
        rules: {
          dictationMin: 0,
          shadowingMin: 0.8,
          day7: { kind: "improve" },
        },
      }),
    );
    expect(screen.getByTestId("pass-target").textContent).toContain(
      "每句念到 80% 以上算念完",
    );
    expect(
      screen.getByRole("link", { name: "調整通關條件" }).getAttribute("href"),
    ).toBe("/videos/test-video#pass-rules");

    fireEvent.click(button("播放並跟讀"));
    finishPlaying();
    say("go");
    expect(screen.getByText(/涵蓋率 50%（門檻 80%）/)).toBeDefined();
  });

  it("shows the default threshold in practice mode too (D272)", async () => {
    let done = startShadowing(null, video.id, 2, 2, today);
    done = submitShadowing(done, 2, 0, { coverage: 0.8 }, today);
    done = submitShadowing(done, 2, 1, { coverage: 1 }, today);
    await renderSession(memoryStore(done), true);
    expect(screen.getByText(/練習模式/)).toBeDefined();
    expect(screen.getByTestId("pass-target").textContent).toContain(
      "每句念到 60% 以上算念完",
    );
  });

  it("plays the first sentence by itself, without listening (D90)", async () => {
    playSegment.mockClear();
    FakeRecognition.last = undefined;
    await renderSession();
    expect(playSegment).toHaveBeenCalledTimes(1);
    expect(playSegment).toHaveBeenLastCalledWith(0.85, 2.25, undefined);
    expect(FakeRecognition.last).toBeUndefined();
  });

  it("plays the sentence, listens after it ends, and passes at 70%+", async () => {
    const store = await renderSession();
    fireEvent.click(button("播放並跟讀"));
    // Padded segment, with a callback for when it ends.
    expect(playSegment).toHaveBeenLastCalledWith(
      0.85,
      2.25,
      expect.any(Function),
    );
    expect(button("播放中…").hasAttribute("disabled")).toBe(true);

    finishPlaying();
    expect(screen.getByText("正在聽你念…")).toBeDefined();
    say("go home");

    expect(screen.getByText(/念完了 · 涵蓋率 100%/)).toBeDefined();
    expect(store.saved()?.days[2]?.sentences?.[0]).toEqual({
      done: true,
      coverage: 1,
    });

    // Focus is on "next"; it plays sentence 2 straight away.
    const next = button("下一句");
    expect(document.activeElement).toBe(next);
    fireEvent.click(next);
    expect(playSegment).toHaveBeenLastCalledWith(
      2.85,
      5.25,
      expect.any(Function),
    );
    expect(screen.getByText("第 2 / 2 句")).toBeDefined();
  });

  it("just reads, without playing first (Joe, 2026-12-26)", async () => {
    const store = await renderSession();
    playSegment.mockClear();
    fireEvent.click(button("只念（不播放）"));
    expect(playSegment).not.toHaveBeenCalled();
    expect(screen.getByText("正在聽你念…")).toBeDefined();
    say("go home");
    expect(store.saved()?.days[2]?.sentences?.[0]?.done).toBe(true);
  });

  it("just listens, without reading after (Joe, 2026-12-26)", async () => {
    await renderSession();
    playSegment.mockClear();
    fireEvent.click(button("只聽這句"));
    expect(playSegment).toHaveBeenCalledTimes(1);
    finishPlaying();
    expect(screen.queryByText("正在聽你念…")).toBeNull();
    expect(FakeRecognition.last).toBeUndefined();
  });

  it("shows a YouTube practice's words and grammar too", async () => {
    renderWithIntl(
      <ShadowingSession
        video={{
          ...video,
          vocab: [
            {
              sentence: 0,
              word: "home",
              pos: "n.",
              zh: "家",
              example: "Go home.",
            },
          ],
          grammar: [],
        }}
        day={2}
        title="第 2 天：跟讀"
        store={memoryStore()}
      />,
    );
    await act(async () => {});
    expect(screen.getByText("家")).toBeDefined();
  });

  it("underlines missed words below 70% and lets the learner try again", async () => {
    const store = await renderSession();
    fireEvent.click(button("播放並跟讀"));
    finishPlaying();
    say("go");

    expect(screen.getByText(/涵蓋率 50%（門檻 60%） · 還差一點/)).toBeDefined();
    const missed = screen.getByText("（漏念）").parentElement;
    expect(missed?.textContent).toBe("home.（漏念）");
    expect(missed?.className).toContain("underline");
    expect(store.saved()?.days[2]?.sentences?.[0]).toEqual({
      done: false,
      coverage: 0.5,
    });

    shadow("go home");
    expect(screen.getByText(/念完了 · 涵蓋率 100%/)).toBeDefined();
    expect(store.saved()?.days[2]?.sentences?.[0]?.done).toBe(true);
  });

  it("goes back to ready with a message when nothing is heard", async () => {
    await renderSession();
    fireEvent.click(button("播放並跟讀"));
    finishPlaying();
    act(() => FakeRecognition.last?.onerror?.({ error: "no-speech" }));
    expect(screen.getByText(/沒有聽到聲音/)).toBeDefined();
    expect(button("播放並跟讀")).toBeDefined();
    expect(screen.queryByRole("button", { name: "我念完了" })).toBeNull();
  });

  it("switches to “I said it” when the microphone is blocked", async () => {
    const store = await renderSession();
    fireEvent.click(button("播放並跟讀"));
    finishPlaying();
    act(() => FakeRecognition.last?.onerror?.({ error: "not-allowed" }));

    expect(screen.getByRole("alert").textContent).toContain("無法使用麥克風");
    expect(button("播放")).toBeDefined();
    fireEvent.click(button("我念完了"));
    expect(store.saved()?.days[2]?.sentences?.[0]).toEqual({
      done: true,
      coverage: null,
    });
    expect(screen.getByText("第 2 / 2 句")).toBeDefined();
  });

  it("offers “I said it” from the start without speech recognition", async () => {
    delete (window as unknown as { webkitSpeechRecognition?: unknown })
      .webkitSpeechRecognition;
    const store = await renderSession();
    expect(screen.getByRole("alert").textContent).toContain(
      "這個瀏覽器不支援語音辨識",
    );
    // Plain playback, no listening afterwards.
    fireEvent.click(button("播放"));
    expect(playSegment).toHaveBeenLastCalledWith(0.85, 2.25, undefined);

    fireEvent.click(button("我念完了"));
    fireEvent.click(button("我念完了"));
    expect(store.saved()?.days[2]?.done).toBe(true);
    expect(screen.getByText("今天的跟讀完成了！")).toBeDefined();
    expect(screen.getAllByText("自行完成")).toHaveLength(2);
  });

  it("offers “I said it” right away in Brave", async () => {
    Object.defineProperty(navigator, "brave", {
      value: {},
      configurable: true,
    });
    try {
      const store = await renderSession();
      const alert = screen.getByRole("alert");
      expect(alert.textContent).toContain("Brave 瀏覽器不支援語音辨識");
      expect(alert.textContent).toContain("請改用 Chrome 或 Edge");
      expect(screen.queryByRole("button", { name: "播放並跟讀" })).toBeNull();
      fireEvent.click(button("我念完了"));
      expect(store.saved()?.days[2]?.sentences?.[0]).toEqual({
        done: true,
        coverage: null,
      });
    } finally {
      delete (navigator as { brave?: unknown }).brave;
    }
  });

  it("switches to “I said it” after two network errors in a row", async () => {
    await renderSession();
    shadowFails("network");
    // The first one only asks to try again.
    expect(screen.getByText(/語音辨識需要網路連線/)).toBeDefined();
    expect(screen.queryByRole("alert")).toBeNull();

    shadowFails("network");
    expect(screen.getByRole("alert").textContent).toContain(
      "這個瀏覽器目前無法使用語音辨識",
    );
    expect(screen.queryByText(/語音辨識需要網路連線/)).toBeNull();
    expect(button("我念完了")).toBeDefined();
  });

  it("finishes the day with the average coverage", async () => {
    const store = await renderSession();
    shadow("go home");
    fireEvent.click(button("下一句"));
    finishPlaying();
    say("we moved to city");

    fireEvent.click(button("查看結果"));
    expect(store.saved()?.days[2]).toMatchObject({ done: true, date: today });
    expect(screen.getByText("今日任務完成")).toBeDefined();
    expect(screen.getByText(/完成 2 \/ 2 句 · 平均涵蓋率 90%/)).toBeDefined();
    expect(screen.getByText("第 3 天（跟讀）明天開放。")).toBeDefined();
    expect(screen.getByRole("link", { name: "看雙語講義" })).toBeDefined();
  });

  it("retries in memory without changing the saved day", async () => {
    let done = startShadowing(null, video.id, 2, 2, today);
    done = submitShadowing(done, 2, 0, { coverage: 0.8 }, today);
    done = submitShadowing(done, 2, 1, { coverage: 1 }, today);
    const store = await renderSession(memoryStore(done), true);

    expect(screen.getByText(/練習模式/)).toBeDefined();
    expect(screen.getByText("第 1 / 2 句")).toBeDefined();
    shadow("go");
    shadow("go home");
    fireEvent.click(button("下一句"));
    finishPlaying();
    say("we moved to the city");
    fireEvent.click(button("查看結果"));

    expect(screen.getByText("練習完成！")).toBeDefined();
    expect(screen.getByText("今天的紀錄不變。")).toBeDefined();
    expect(store.saved()).toBe(done);
  });

  it("lists each sentence with its best coverage", async () => {
    await renderSession();
    shadow("go");
    const list = screen.getByRole("list");
    const first = within(list).getAllByRole("listitem")[0];
    expect(first.getAttribute("aria-current")).toBe("step");
    expect(first.textContent).toContain("50%");
  });
});

describe("ShadowingSession with a created practice", () => {
  it("shows each sentence's Chinese, vocabulary, and grammar while shadowing", async () => {
    renderWithIntl(
      <ShadowingSession
        video={{
          id: "p-00000000-0000-4000-8000-000000000001",
          title: "我的練習",
          sentences: video.sentences.map((s) => ({ ...s, start: 0, end: 0 })),
          vocab: [
            {
              sentence: 0,
              word: "home",
              pos: "n.",
              zh: "家",
              example: "I'm home.",
            },
            {
              sentence: 1,
              word: "move",
              pos: "v.",
              zh: "搬家",
              example: "We moved.",
            },
          ],
          grammar: [
            {
              sentence: 1,
              point: "move to + place",
              explanation: "搬到某地",
              example: "They moved to Taipei.",
            },
          ],
          audioUrls: ["https://cdn.test/a.wav", "https://cdn.test/b.wav"],
        }}
        day={2}
        title="第 2 天：跟讀"
        store={memoryStore()}
      />,
    );
    await act(async () => {});
    // Shown, not folded away, and only the current sentence's notes.
    expect(screen.queryByText("中文")).toBeNull();
    expect(screen.getByText("回家。")).toBeDefined();
    expect(screen.getByText("home")).toBeDefined();
    expect(screen.queryByText("move to + place")).toBeNull();
  });

  it("shows the meaning once, under the sentence, not again in the notes (D78)", async () => {
    await renderSession();
    expect(document.querySelector("details")).toBeNull();
    expect(screen.queryByText("home")).toBeNull();
  });

  it("celebrates a 100% sentence (D52)", async () => {
    await renderSession();
    shadow("go home");
    expect(document.querySelector("[data-perfect-burst]")).not.toBeNull();
  });

  it("after 5 tries under 50%, offers tips and skipping, and reports (D52)", async () => {
    const store = memoryStore();
    const reportTrouble = vi.fn().mockResolvedValue({ ok: true });
    renderWithIntl(
      <ShadowingSession
        video={video}
        day={2}
        title="第 2 天：跟讀"
        store={store}
        reportTrouble={reportTrouble}
      />,
    );
    await act(async () => {});
    shadow("go home");
    fireEvent.click(button("下一句"));
    finishPlaying();
    say("we");
    for (let i = 0; i < 3; i++) shadow("we");
    expect(screen.queryByRole("dialog")).toBeNull();
    shadow("city");

    const dialog = screen.getByRole("dialog", {
      name: "這句好像一直辨識不出來",
    });
    expect(within(dialog).getByText(/連續 5 次都不到一半/)).toBeDefined();
    fireEvent.click(
      within(dialog).getByRole("button", { name: "跳過這句並回報" }),
    );

    expect(reportTrouble).toHaveBeenCalledWith(
      expect.objectContaining({
        videoId: "test-video",
        sentenceIndex: 1,
        skipped: true,
        attempts: [
          { coverage: 0.2, heard: "we" },
          { coverage: 0.2, heard: "we" },
          { coverage: 0.2, heard: "we" },
          { coverage: 0.2, heard: "we" },
          { coverage: 0.2, heard: "city" },
        ],
      }),
    );
    expect(store.saved()?.days[2]).toMatchObject({
      done: true,
      sentences: [
        { done: true, coverage: 1 },
        { done: true, coverage: 0.2, skipped: true },
      ],
    });
  });

  it("a passing try or 'try again' starts the count over", async () => {
    const reportTrouble = vi.fn().mockResolvedValue({ ok: true });
    renderWithIntl(
      <ShadowingSession
        video={video}
        day={2}
        title="第 2 天：跟讀"
        store={memoryStore()}
        reportTrouble={reportTrouble}
      />,
    );
    await act(async () => {});
    for (let i = 0; i < 5; i++) shadow("nothing");
    fireEvent.click(
      within(screen.getByRole("dialog")).getByRole("button", {
        name: "再試一次",
      }),
    );
    expect(reportTrouble).toHaveBeenLastCalledWith(
      expect.objectContaining({ skipped: false }),
    );
    expect(screen.queryByRole("dialog")).toBeNull();
    for (let i = 0; i < 4; i++) shadow("nothing");
    expect(screen.queryByRole("dialog")).toBeNull();
  });
});

describe("ShadowingSession hands-free (D125)", () => {
  beforeEach(() => localStorage.removeItem(HANDS_FREE_KEY));

  it("waits for one tap, then plays, listens, and moves on by itself", async () => {
    const store = await renderSession();
    // Nothing plays, and no microphone, before "Start practice".
    expect(playSegment).not.toHaveBeenCalled();
    expect(screen.getByText(/按「開始練習」後自動播放/)).toBeDefined();
    fireEvent.click(button("開始練習"));
    expect(screen.getByText("播放中")).toBeDefined();
    finishPlaying();
    // Listening starts on its own after the sentence.
    expect(screen.getByText("請跟著念")).toBeDefined();
    act(() =>
      FakeRecognition.last?.onresult?.({
        results: [[{ transcript: "go home" }]],
      }),
    );
    expect(screen.getByText("辨識中…")).toBeDefined();
    act(() => vi.advanceTimersByTime(SILENCE_MS));
    expect(screen.getByText(/念完了 · 涵蓋率 100%/)).toBeDefined();
    expect(store.saved()?.days[2]?.sentences?.[0]?.done).toBe(true);

    // Passed: the next sentence plays by itself.
    act(() => vi.advanceTimersByTime(HANDS_FREE_NEXT_MS));
    expect(screen.getByText("第 2 / 2 句")).toBeDefined();
    expect(playSegment).toHaveBeenLastCalledWith(
      2.85,
      5.25,
      expect.any(Function),
    );
  });

  it("plays the sentence again and listens when the try didn't pass", async () => {
    await renderSession();
    fireEvent.click(button("開始練習"));
    finishPlaying();
    say("go");
    expect(screen.getByText(/涵蓋率 50%/)).toBeDefined();
    playSegment.mockClear();
    act(() => vi.advanceTimersByTime(HANDS_FREE_RETRY_MS));
    expect(screen.getByText("第 1 / 2 句")).toBeDefined();
    expect(playSegment).toHaveBeenLastCalledWith(
      0.85,
      2.25,
      expect.any(Function),
    );
    finishPlaying();
    expect(screen.getByText("請跟著念")).toBeDefined();
  });

  it("pauses at any time and resumes the same sentence", async () => {
    await renderSession();
    fireEvent.click(button("開始練習"));
    finishPlaying();
    say("go home");
    fireEvent.click(button("暫停"));
    expect(screen.getByText(/已暫停/)).toBeDefined();
    act(() => vi.advanceTimersByTime(HANDS_FREE_NEXT_MS * 3));
    // Still on sentence 1: nothing moved on while paused.
    expect(screen.getByText("第 1 / 2 句")).toBeDefined();
    fireEvent.click(button("繼續"));
    expect(screen.getByText("第 2 / 2 句")).toBeDefined();
  });

  it("stops after a recognition error instead of looping", async () => {
    await renderSession();
    fireEvent.click(button("開始練習"));
    finishPlaying();
    act(() => FakeRecognition.last?.onerror?.({ error: "no-speech" }));
    playSegment.mockClear();
    act(() => vi.advanceTimersByTime(HANDS_FREE_RETRY_MS * 3));
    expect(playSegment).not.toHaveBeenCalled();
    expect(button("播放並跟讀")).toBeDefined();
  });

  it("with the microphone blocked, falls back to “I said it” and still plays the next one", async () => {
    await renderSession();
    fireEvent.click(button("開始練習"));
    finishPlaying();
    act(() => FakeRecognition.last?.onerror?.({ error: "not-allowed" }));
    expect(screen.getByRole("alert").textContent).toMatch(/麥克風/);
    playSegment.mockClear();
    fireEvent.click(button("我念完了"));
    expect(screen.getByText("第 2 / 2 句")).toBeDefined();
    expect(playSegment).toHaveBeenCalledTimes(1);
  });

  it("can be turned off on the page, back to the buttons", async () => {
    await renderSession();
    fireEvent.click(screen.getByRole("checkbox", { name: /免手動練習/ }));
    expect(localStorage.getItem(HANDS_FREE_KEY)).toBe("off");
    expect(button("播放並跟讀")).toBeDefined();
  });
});

describe("ShadowingSession after a sentence passes (D273)", () => {
  it("replays the sentence and reads it again, keeping the best record", async () => {
    const store = await renderSession();
    shadow("go home");
    expect(screen.getByText(/念完了 · 涵蓋率 100%/)).toBeDefined();

    // Replay: plays the same sentence, nothing else changes.
    playSegment.mockClear();
    fireEvent.click(button("重播"));
    expect(playSegment).toHaveBeenLastCalledWith(0.85, 2.25, undefined);
    expect(screen.getByText(/念完了 · 涵蓋率 100%/)).toBeDefined();

    // Read again: plays, listens, and shows this try's coverage.
    fireEvent.click(button("再念一次"));
    finishPlaying();
    expect(screen.getByText("正在聽你念…")).toBeDefined();
    say("go");
    expect(
      screen.getByText(/涵蓋率 50%（門檻 60%） · 這句已經念完了/),
    ).toBeDefined();
    // The worse try never un-passes it or lowers its coverage.
    expect(store.saved()?.days[2]?.sentences?.[0]).toEqual({
      done: true,
      coverage: 1,
    });
    // Still free to move on.
    fireEvent.click(button("下一句"));
    expect(screen.getByText("第 2 / 2 句")).toBeDefined();
  });

  it("a better try raises the stored coverage", async () => {
    const store = await renderSession();
    shadow("go home");
    fireEvent.click(button("下一句"));
    finishPlaying();
    say("we moved to city");
    expect(screen.getByText(/念完了 · 涵蓋率 80%/)).toBeDefined();
    expect(store.saved()?.days[2]?.done).toBe(true);
    // The day is finished, so its record no longer changes…
    fireEvent.click(button("再念一次"));
    finishPlaying();
    say("we moved to the city");
    // …but this try's coverage shows.
    expect(screen.getByText(/念完了 · 涵蓋率 100%/)).toBeDefined();
    expect(store.saved()?.days[2]?.sentences?.[1]?.coverage).toBe(0.8);
    fireEvent.click(button("查看結果"));
    expect(screen.getByText("今天的跟讀完成了！")).toBeDefined();
  });

  it("before the day is done, a better try raises the stored coverage", async () => {
    let started = startShadowing(null, video.id, 2, 2, today);
    started = submitShadowing(started, 2, 1, { coverage: 0.8 }, today);
    const store = await renderSession(memoryStore(started));
    expect(screen.getByText("第 1 / 2 句")).toBeDefined();
    fireEvent.click(button(/重播或再念一次：.*We moved/));
    shadow("we moved to the city");
    expect(store.saved()?.days[2]?.sentences?.[1]).toEqual({
      done: true,
      coverage: 1,
    });
    // "Next" goes back to the sentence still open.
    fireEvent.click(button("下一句"));
    expect(screen.getByText("第 1 / 2 句")).toBeDefined();
  });

  it("goes back to a done sentence from the list to replay and read it again", async () => {
    const store = await renderSession();
    shadow("go home");
    fireEvent.click(button("下一句"));
    // Not while sentence 2 plays or listens.
    expect(screen.queryByRole("button", { name: /重播或再念一次/ })).toBeNull();
    finishPlaying();
    act(() => FakeRecognition.last?.onerror?.({ error: "no-speech" }));
    playSegment.mockClear();

    fireEvent.click(button(/重播或再念一次：.*Go home\./));
    expect(screen.getByText("第 1 / 2 句")).toBeDefined();
    // It plays by itself, without listening; focus is on reading it again.
    expect(playSegment).toHaveBeenLastCalledWith(0.85, 2.25, undefined);
    expect(document.activeElement).toBe(button("播放並跟讀"));
    shadow("go home");
    expect(screen.getByText(/念完了 · 涵蓋率 100%/)).toBeDefined();
    // "Next" goes to the sentence still open.
    fireEvent.click(button("下一句"));
    expect(screen.getByText("第 2 / 2 句")).toBeDefined();
    expect(store.saved()?.days[2]?.sentences?.[1]?.done).toBe(false);
  });

  it("from the results, reads a sentence again without changing the finished day", async () => {
    let done = startShadowing(null, video.id, 2, 2, today);
    done = submitShadowing(done, 2, 0, { coverage: 0.8 }, today);
    done = submitShadowing(done, 2, 1, { coverage: 1 }, today);
    const store = await renderSession(memoryStore(done));
    expect(screen.getByText("今天的跟讀完成了！")).toBeDefined();

    fireEvent.click(button(/重播或再念一次：.*Go home\./));
    expect(screen.getByText("第 1 / 2 句")).toBeDefined();
    shadow("go home");
    expect(screen.getByText(/念完了 · 涵蓋率 100%/)).toBeDefined();
    // A finished day never changes.
    expect(store.saved()).toBe(done);

    fireEvent.click(button("查看結果"));
    expect(screen.getByText("今天的跟讀完成了！")).toBeDefined();
  });

  it("without reading, “See results” leads back from a reopened sentence", async () => {
    let done = startShadowing(null, video.id, 2, 2, today);
    done = submitShadowing(done, 2, 0, { coverage: 0.8 }, today);
    done = submitShadowing(done, 2, 1, { coverage: 1 }, today);
    await renderSession(memoryStore(done));
    fireEvent.click(button(/重播或再念一次：.*We moved/));
    expect(screen.getByText("第 2 / 2 句")).toBeDefined();
    fireEvent.click(button("查看結果"));
    expect(screen.getByText("今天的跟讀完成了！")).toBeDefined();
  });
});

describe("ShadowingSession hands-free after a pass (D273)", () => {
  beforeEach(() => localStorage.removeItem(HANDS_FREE_KEY));

  it("“Read again” cancels moving on, and a short re-read still moves on", async () => {
    const store = await renderSession();
    fireEvent.click(button("開始練習"));
    finishPlaying();
    say("go home");
    expect(screen.getByText(/念完了 · 涵蓋率 100%/)).toBeDefined();

    // Before the pause ends, read it again: no moving on.
    fireEvent.click(button("再念一次"));
    act(() => vi.advanceTimersByTime(HANDS_FREE_NEXT_MS * 2));
    expect(screen.getByText("第 1 / 2 句")).toBeDefined();
    finishPlaying();
    say("go");
    expect(
      screen.getByText(/涵蓋率 50%（門檻 60%） · 這句已經念完了/),
    ).toBeDefined();
    expect(store.saved()?.days[2]?.sentences?.[0]?.done).toBe(true);

    // The sentence is done, so it moves on instead of trying again.
    act(() => vi.advanceTimersByTime(HANDS_FREE_NEXT_MS));
    expect(screen.getByText("第 2 / 2 句")).toBeDefined();
  });
});
