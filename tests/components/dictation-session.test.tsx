import { act, fireEvent, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  DictationSession,
  SKIP_CONFIRM_MS,
} from "@/components/DictationSession";
import {
  DICTATION_AUTO_KEY,
  DICTATION_AUTO_NEXT_MS,
  HANDS_FREE_KEY,
} from "@/lib/hands-free";
import { startDictation, submitAnswer } from "@/lib/dictation";
import { LOOP_GAP_MS, LOOP_STORAGE_KEY } from "@/lib/player/loop";
import { createProgress, type Progress } from "@/lib/progress";
import type { PassRules } from "@/lib/pass-rules";
import type { DictationPlan } from "@/lib/dictation-plan";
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

const playSentence = vi.hoisted(() => vi.fn());
vi.mock("@/components/audio/useAudioPlayer", () => ({
  useAudioPlayer: () => ({
    status: "ready",
    error: null,
    isPlaying: false,
    playSentence,
    stop: vi.fn(),
  }),
}));

// A short fixture keeps the flow readable; real videos are tested elsewhere.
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
  vocab: [
    { sentence: 1, word: "move", pos: "v.", zh: "搬家", example: "We moved." },
  ],
  grammar: [
    {
      sentence: 1,
      point: "move to + place",
      explanation: "搬到某個地方。",
      example: "They moved to Tainan.",
    },
  ],
};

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

async function renderSession(store = memoryStore()) {
  renderWithIntl(
    <DictationSession
      video={video}
      day={1}
      title="第 1 天：精聽聽寫"
      store={store}
    />,
  );
  await act(async () => {}); // load progress
  // The first sentence played by itself (D90); tests count plays after it.
  playSegment.mockClear();
  playSentence.mockClear();
  return store;
}

const input = () => screen.getByRole("textbox", { name: "你聽到的句子" });

// Manual mode is the default (D274); shadowing's hands-free switch (on by
// default, D125) doesn't change dictation.
beforeEach(() => {
  localStorage.removeItem(DICTATION_AUTO_KEY);
  localStorage.removeItem(HANDS_FREE_KEY);
});

describe("DictationSession", () => {
  beforeEach(() => playSegment.mockClear());

  it("starts at sentence 1 with the caption reminder and saves a fresh progress", async () => {
    const store = await renderSession();
    expect(screen.getByText("第 1 / 2 句")).toBeDefined();
    expect(screen.getByText(/CC 按鈕關閉/)).toBeDefined();
    expect(store.saved()?.days[1]).toEqual({
      done: false,
      answers: [null, null],
    });
    expect(document.activeElement).toBe(input());
  });

  it("won't submit an empty answer", async () => {
    await renderSession();
    expect(
      screen.getByRole("button", { name: "送出" }).hasAttribute("disabled"),
    ).toBe(true);
    await userEvent.type(input(), "   {Enter}");
    expect(screen.queryByText("你的答案")).toBeNull();
  });

  it("shows two-line feedback after Enter, then plays the next sentence", async () => {
    const store = await renderSession();
    await userEvent.type(input(), "go hom{Enter}");

    const feedback = screen.getByRole("status");
    expect(within(feedback).getByText("你的答案")).toBeDefined();
    expect(within(feedback).getByText("hom").tagName).toBe("DEL");
    expect(within(feedback).getByText("home.")).toBeDefined();
    expect(within(feedback).getByText("這句正確率 50%")).toBeDefined();
    expect(store.saved()?.days[1]?.answers).toEqual(["go hom", null]);

    // Focus moved to "next"; Enter continues and auto-plays sentence 2 (padded).
    const next = screen.getByRole("button", { name: "下一句" });
    expect(document.activeElement).toBe(next);
    await userEvent.keyboard("{Enter}");
    expect(playSegment).toHaveBeenLastCalledWith(
      2.85,
      5.25,
      expect.any(Function),
    );
    expect(screen.getByText("第 2 / 2 句")).toBeDefined();
    expect(document.activeElement).toBe(input());
  });

  it("explains each sentence once it is answered", async () => {
    await renderSession();
    expect(screen.queryByText("回家。")).toBeNull();

    // Sentence 1 has no vocabulary or grammar: translation only.
    await userEvent.type(input(), "go home{Enter}");
    expect(screen.getByText("回家。")).toBeDefined();
    expect(screen.queryByRole("heading", { name: "單字與片語" })).toBeNull();
    expect(screen.queryByRole("heading", { name: "文法" })).toBeNull();
    // All right: nothing misheard to show.
    expect(
      screen.queryByRole("heading", { name: "你這句聽錯的地方" }),
    ).toBeNull();

    await userEvent.keyboard("{Enter}");
    expect(screen.queryByText("回家。")).toBeNull();
    await userEvent.type(input(), "we moved to the city{Enter}");
    expect(screen.getByText("我們搬到城市。")).toBeDefined();
    expect(screen.getByRole("heading", { name: "單字與片語" })).toBeDefined();
    expect(screen.getByText("move").getAttribute("lang")).toBe("en");
    expect(screen.getByText(/搬家/)).toBeDefined();
    expect(screen.getByRole("heading", { name: "文法" })).toBeDefined();
    expect(screen.getByText("move to + place")).toBeDefined();
    expect(screen.getByText("搬到某個地方。")).toBeDefined();
    // Examples stay in the handout.
    expect(screen.queryByText("We moved.")).toBeNull();
  });

  it("puts what was misheard first, highlighted (D68)", async () => {
    await renderSession();
    await userEvent.type(input(), "go home{Enter}");
    await userEvent.keyboard("{Enter}");
    await userEvent.type(input(), "we move to city{Enter}");
    const mistakes = screen
      .getByRole("heading", { name: "你這句聽錯的地方" })
      .closest("section")!;
    const marks = [...mistakes.querySelectorAll("mark.mark-miss")].map(
      (mark) => mark.textContent,
    );
    // The missed words, then the vocabulary they belong to.
    expect(marks).toEqual([
      "你聽錯的字：moved",
      "你聽錯的字：the",
      "你聽錯的字：move",
    ]);
  });

  it("explains a skipped sentence too", async () => {
    await renderSession();
    await userEvent.click(screen.getByRole("button", { name: "跳過" }));
    await userEvent.click(screen.getByRole("button", { name: "確定跳過？" }));
    expect(screen.getByText("回家。")).toBeDefined();
  });

  it("finishes the day and shows the score and review", async () => {
    const store = await renderSession();
    await userEvent.type(input(), "go home{Enter}");
    await userEvent.keyboard("{Enter}");
    await userEvent.type(input(), "we move to the city{Enter}");

    expect(screen.getByRole("button", { name: "查看結果" })).toBeDefined();
    await userEvent.keyboard("{Enter}");

    // 2/2 + 4/5 = 6/7 ≈ 86%, passed styling comes from ScoreBadge.
    expect(screen.getByText("86%")).toBeDefined();
    expect(screen.getByText("第 1 天完成！明天開始跟讀。")).toBeDefined();
    expect(screen.getByRole("heading", { name: "逐句回顧" })).toBeDefined();
    expect(store.saved()?.days[1]).toMatchObject({ done: true, score: 6 / 7 });
    expect(
      screen.getByRole("link", { name: "回影片頁" }).getAttribute("href"),
    ).toBe("/videos/test-video");
  });

  it("resumes at the first unanswered sentence", async () => {
    const partly = submitAnswer(
      startDictation(null, video.id, 1, 2, "2026-10-27"),
      1,
      0,
      "go home",
      video.sentences,
      "2026-10-27",
    );
    await renderSession(memoryStore(partly));
    expect(screen.getByText("第 2 / 2 句")).toBeDefined();
    expect(screen.getByText("Go home.")).toBeDefined(); // done row revealed
    // Progress bar shows 1 of 2 answered; the label says where you are.
    expect(
      screen
        .getByRole("progressbar", { name: "第 2 / 2 句" })
        .getAttribute("aria-valuenow"),
    ).toBe("1");
  });

  it("shows the results directly when the day is already done", async () => {
    let done = startDictation(null, video.id, 1, 2, "2026-10-27");
    done = submitAnswer(done, 1, 0, "go home", video.sentences, "2026-10-27");
    done = submitAnswer(done, 1, 1, "x", video.sentences, "2026-10-27");
    await renderSession(memoryStore(done));
    expect(screen.getByRole("heading", { name: "逐句回顧" })).toBeDefined();
    expect(screen.queryByRole("textbox")).toBeNull();
  });

  it("tells the user when progress can't be saved", async () => {
    const store = memoryStore();
    store.save = vi.fn(async () => {
      throw new Error("QuotaExceededError");
    });
    await renderSession(store);
    expect(screen.getByRole("alert").textContent).toContain("無法儲存進度");
  });
});

describe("DictationSession controls", () => {
  beforeEach(() => playSegment.mockClear());

  it("uses a textarea where Enter submits instead of adding a new line", async () => {
    await renderSession();
    expect(input().tagName).toBe("TEXTAREA");
    await userEvent.type(input(), "go home{Enter}");
    expect(screen.getByText("你的答案")).toBeDefined();
  });

  it("doesn't submit on Enter while an input method is composing", async () => {
    await renderSession();
    await userEvent.type(input(), "go home");
    fireEvent.keyDown(input(), { key: "Enter", isComposing: true });
    fireEvent.keyDown(input(), { key: "Enter", keyCode: 229 });
    expect(screen.queryByText("你的答案")).toBeNull();
    expect((input() as HTMLTextAreaElement).value).toBe("go home");
  });

  it("plays the first sentence by itself, then replays it from the button (D90)", async () => {
    renderWithIntl(
      <DictationSession
        video={video}
        day={1}
        title="第 1 天"
        store={memoryStore()}
      />,
    );
    await act(async () => {});
    expect(playSegment).toHaveBeenCalledTimes(1);
    expect(playSegment).toHaveBeenLastCalledWith(
      0.85,
      2.25,
      expect.any(Function),
    );
    await userEvent.click(screen.getByRole("button", { name: "重播" }));
    expect(playSegment).toHaveBeenCalledTimes(2);
  });

  it("with Loop on, replays 1.5 s after each ending until answered (D90)", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      await renderSession();
      fireEvent.click(screen.getByRole("button", { name: "循環播放" }));
      expect(
        screen
          .getByRole("button", { name: "循環播放" })
          .getAttribute("aria-pressed"),
      ).toBe("true");
      // Turning it on plays right away; each ending schedules another.
      expect(playSegment).toHaveBeenCalledTimes(1);
      act(() => playSegment.mock.lastCall?.[2]());
      act(() => vi.advanceTimersByTime(LOOP_GAP_MS - 1));
      expect(playSegment).toHaveBeenCalledTimes(1);
      act(() => vi.advanceTimersByTime(1));
      expect(playSegment).toHaveBeenCalledTimes(2);
      // Submitting stops it.
      act(() => playSegment.mock.lastCall?.[2]());
      fireEvent.change(input(), { target: { value: "go home" } });
      fireEvent.keyDown(input(), { key: "Enter" });
      act(() => vi.advanceTimersByTime(LOOP_GAP_MS * 2));
      expect(playSegment).toHaveBeenCalledTimes(2);
      expect(localStorage.getItem(LOOP_STORAGE_KEY)).toBe("1");
    } finally {
      localStorage.removeItem(LOOP_STORAGE_KEY);
      vi.useRealTimers();
    }
  });

  it.each([
    ["Ctrl+Space", "{Control>} {/Control}"],
    ["Ctrl+Enter", "{Control>}{Enter}{/Control}"],
  ])("replays with %s without typing or submitting", async (_, keys) => {
    await renderSession();
    await userEvent.type(input(), "go");
    await userEvent.keyboard(keys);
    expect(playSegment).toHaveBeenCalledTimes(1);
    expect((input() as HTMLTextAreaElement).value).toBe("go");
    expect(screen.queryByText("你的答案")).toBeNull();
  });

  it("replays with the shortcut while the feedback is showing", async () => {
    await renderSession();
    await userEvent.type(input(), "go home{Enter}");
    await userEvent.keyboard("{Control>}{Enter}{/Control}");
    expect(playSegment).toHaveBeenCalledTimes(1);
    // Ctrl+Enter must not trigger the focused "next" button.
    expect(screen.getByText("你的答案")).toBeDefined();
  });

  it("asks for a second click before skipping", async () => {
    const store = await renderSession();
    await userEvent.click(screen.getByRole("button", { name: "跳過" }));
    expect(screen.queryByText("你的答案")).toBeNull();

    await userEvent.click(screen.getByRole("button", { name: "確定跳過？" }));
    const feedback = screen.getByRole("status");
    expect(within(feedback).getByText("（未作答）")).toBeDefined();
    expect(within(feedback).getByText("這句正確率 0%")).toBeDefined();
    expect(store.saved()?.days[1]?.answers).toEqual(["", null]);
  });

  it("cancels a pending skip after a few seconds", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      await renderSession();
      const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
      await user.click(screen.getByRole("button", { name: "跳過" }));
      expect(screen.getByRole("button", { name: "確定跳過？" })).toBeDefined();
      act(() => vi.advanceTimersByTime(SKIP_CONFIRM_MS));
      expect(screen.getByRole("button", { name: "跳過" })).toBeDefined();
    } finally {
      vi.useRealTimers();
    }
  });

  it("shows the keyboard shortcuts", async () => {
    await renderSession();
    expect(
      screen.getByText("Enter 送出 · Ctrl＋空白 或 Ctrl＋Enter 重播"),
    ).toBeDefined();
  });
});

describe("DictationSession replay shortcut default handling", () => {
  beforeEach(() => playSegment.mockClear());

  // user-event never types or clicks while Ctrl is held, so check the browser
  // default is cancelled directly: that's what stops a typed space, a new
  // line, or the focused "next" button from firing in real browsers.
  it.each([
    ["Ctrl+Space", { key: " ", code: "Space", ctrlKey: true }],
    ["Ctrl+Enter", { key: "Enter", code: "Enter", ctrlKey: true }],
  ])("cancels the browser default for %s", async (_, init) => {
    await renderSession();
    const notCancelled = fireEvent.keyDown(input(), init);
    expect(notCancelled).toBe(false);
    expect(playSegment).toHaveBeenCalledTimes(1);
  });

  it("leaves other Ctrl shortcuts alone", async () => {
    await renderSession();
    const notCancelled = fireEvent.keyDown(input(), {
      key: "a",
      ctrlKey: true,
    });
    expect(notCancelled).toBe(true);
    expect(playSegment).not.toHaveBeenCalled();
  });
});

describe("DictationSession loading state", () => {
  it("shows the page content below the practice area while loading", () => {
    // A store that never resolves keeps the session in its loading state.
    const pending: ProgressStore = {
      get: () => new Promise(() => {}),
      save: async () => {},
      list: async () => [],
      remove: async () => {},
    };
    renderWithIntl(
      <DictationSession video={video} day={1} title="第 1 天" store={pending}>
        <p>Credits</p>
      </DictationSession>,
    );
    expect(screen.getByText("載入進度中…")).toBeDefined();
    expect(screen.getByText("Credits")).toBeDefined();
  });
});

describe("DictationSession layout by screen width", () => {
  const scrolled: { element: Element; options: unknown }[] = [];

  /** Pretends the screen is wide (≥ 64rem) or not, with optional reduced motion. */
  function screenIs(wide: boolean, reduceMotion = false) {
    window.matchMedia = vi.fn((query: string) => ({
      matches: query.includes("min-width: 64rem")
        ? wide
        : query.includes("reduce")
          ? reduceMotion
          : false,
    })) as unknown as typeof window.matchMedia;
  }

  beforeEach(() => {
    scrolled.length = 0;
    playSegment.mockClear();
    Element.prototype.scrollIntoView = function (options) {
      scrolled.push({ element: this, options });
    };
  });

  afterEach(() => {
    delete (window as { matchMedia?: unknown }).matchMedia;
    delete (Element.prototype as { scrollIntoView?: unknown }).scrollIntoView;
  });

  it("shows the meaning right under the sentence after answering (D78)", async () => {
    screenIs(true);
    await renderSession();
    await userEvent.type(input(), "go home{Enter}");
    const meaning = screen.getByText("回家。");
    // In the feedback, under the sentence, and only once.
    expect(screen.getByRole("status").contains(meaning)).toBe(true);
    expect(screen.getAllByText("回家。")).toHaveLength(1);
    // Wide screens fit it all: no scrolling.
    expect(scrolled).toEqual([]);
  });

  it("scrolls the feedback to the top on narrow screens after answering", async () => {
    screenIs(false);
    await renderSession();
    scrolled.length = 0; // ignore the input focus on load
    await userEvent.type(input(), "go home{Enter}");

    const feedback = screen.getByRole("status");
    expect(scrolled.at(-1)).toEqual({
      element: feedback,
      options: { block: "start", behavior: "smooth" },
    });
  });

  it("brings the video back before replaying on narrow screens", async () => {
    screenIs(false);
    await renderSession();
    await userEvent.type(input(), "go home{Enter}");
    scrolled.length = 0;

    await userEvent.click(screen.getByRole("button", { name: "重播" }));
    expect(scrolled).toHaveLength(1);
    expect(scrolled[0].element.contains(screen.getByText(/CC 按鈕關閉/))).toBe(
      true,
    );
    expect(playSegment).toHaveBeenCalled();

    scrolled.length = 0;
    fireEvent.keyDown(window, { key: "Enter", ctrlKey: true });
    expect(scrolled).toHaveLength(1);
  });

  it("jumps instead of smooth-scrolling with reduced motion", async () => {
    screenIs(false, true);
    await renderSession();
    await userEvent.type(input(), "go home{Enter}");
    expect(scrolled.at(-1)?.options).toEqual({
      block: "start",
      behavior: "auto",
    });
  });
});

describe("DictationSession perfect sentence", () => {
  function reduceMotion(reduce: boolean) {
    window.matchMedia = vi.fn((query: string) => ({
      matches: query.includes("reduce") ? reduce : false,
    })) as unknown as typeof window.matchMedia;
  }

  afterEach(() => {
    delete (window as { matchMedia?: unknown }).matchMedia;
  });

  const burst = () => document.querySelector("[data-perfect-burst]");

  it("bursts confetti for 100% without blocking Enter, not for less", async () => {
    reduceMotion(false);
    await renderSession();
    await userEvent.type(input(), "Go home{Enter}");
    expect(burst()).not.toBeNull();
    expect(burst()!.getAttribute("aria-hidden")).toBe("true");
    expect(burst()!.classList.contains("pointer-events-none")).toBe(true);
    expect(screen.queryByText("完美！")).toBeNull();

    // Enter still goes on to the next sentence.
    await userEvent.keyboard("{Enter}");
    expect(screen.getByText("第 2 / 2 句")).toBeDefined();
    await userEvent.type(input(), "we moved to a city{Enter}");
    expect(burst()).toBeNull();
  });

  it("shows a still “Perfect!” with reduced motion", async () => {
    reduceMotion(true);
    await renderSession();
    await userEvent.type(input(), "go home{Enter}");
    expect(burst()).toBeNull();
    expect(
      within(screen.getByRole("status")).getByText("完美！"),
    ).toBeDefined();
  });

  it("bursts in a retry too", async () => {
    reduceMotion(false);
    await renderSession();
    await userEvent.type(input(), "go home{Enter}");
    await userEvent.keyboard("{Enter}");
    await userEvent.type(input(), "we moved to the city{Enter}");
    await userEvent.keyboard("{Enter}");
    fireEvent.click(screen.getByRole("button", { name: /再練一次/ }));
    await userEvent.type(input(), "go home{Enter}");
    expect(screen.getByText(/練習模式/)).toBeDefined();
    expect(burst()).not.toBeNull();
  });
});

describe("DictationSession with a created practice", () => {
  beforeEach(() => {
    playSegment.mockClear();
    playSentence.mockClear();
  });

  it("plays each sentence's own audio, with no YouTube or caption hint", async () => {
    const store = memoryStore();
    renderWithIntl(
      <DictationSession
        video={{
          id: "p-00000000-0000-4000-8000-000000000001",
          title: "我的練習",
          sentences: video.sentences.map((s) => ({ ...s, start: 0, end: 0 })),
          vocab: [],
          grammar: [],
          audioUrls: ["https://cdn.test/a.wav", "https://cdn.test/b.wav"],
        }}
        day={1}
        title="第 1 天：精聽聽寫"
        store={store}
      />,
    );
    await act(async () => {});
    expect(screen.getByText("聲音練習")).toBeDefined();
    expect(screen.queryByText(/CC 按鈕關閉/)).toBeNull();
    // The title isn't marked English: learners name their own practices.
    expect(screen.getByText("我的練習").getAttribute("lang")).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "重播" }));
    expect(playSentence).toHaveBeenLastCalledWith(0, expect.any(Function));
    expect(playSegment).not.toHaveBeenCalled();

    await userEvent.type(input(), "go home{Enter}");
    expect(store.saved()?.days[1]?.answers).toEqual(["go home", null]);
  });
});

describe("DictationSession manual mode (default, D274)", () => {
  beforeEach(() => playSegment.mockClear());
  afterEach(() => vi.useRealTimers());

  it("has no Start button and never moves on by itself", async () => {
    renderWithIntl(
      <DictationSession
        video={video}
        day={1}
        title="第 1 天：精聽聽寫"
        store={memoryStore()}
      />,
    );
    await act(async () => {});
    // The first sentence played by itself once the player was ready (D90).
    expect(playSegment).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole("button", { name: "開始練習" })).toBeNull();
    expect(screen.queryByRole("button", { name: "暫停" })).toBeNull();
    const toggle = screen.getByRole("checkbox", { name: /聽寫自動模式/ });
    expect((toggle as HTMLInputElement).checked).toBe(false);

    vi.useFakeTimers();
    fireEvent.change(input(), { target: { value: "go home" } });
    fireEvent.keyDown(input(), { key: "Enter" });
    act(() => vi.advanceTimersByTime(DICTATION_AUTO_NEXT_MS * 3));
    expect(screen.getByRole("button", { name: "下一句" })).toBeDefined();
    expect(screen.getByText("第 1 / 2 句")).toBeDefined();
  });
});

describe("DictationSession auto mode (D274)", () => {
  beforeEach(() => {
    localStorage.setItem(DICTATION_AUTO_KEY, "on");
    playSegment.mockClear();
  });
  afterEach(() => vi.useRealTimers());

  async function renderAuto() {
    renderWithIntl(
      <DictationSession
        video={video}
        day={1}
        title="第 1 天：精聽聽寫"
        store={memoryStore()}
      />,
    );
    await act(async () => {});
  }

  function answer(text: string) {
    fireEvent.change(input(), { target: { value: text } });
    fireEvent.keyDown(input(), { key: "Enter" });
  }

  it("waits for “Start practice”, then moves on and plays after each answer", async () => {
    await renderAuto();
    expect(playSegment).not.toHaveBeenCalled();
    expect(screen.getByText(/按「開始練習」後自動播放/)).toBeDefined();
    fireEvent.click(screen.getByRole("button", { name: "開始練習" }));
    expect(playSegment).toHaveBeenCalledTimes(1);
    expect(document.activeElement).toBe(input());

    vi.useFakeTimers();
    answer("go home");
    expect(screen.getByText("馬上進下一句…")).toBeDefined();
    playSegment.mockClear();
    act(() => vi.advanceTimersByTime(DICTATION_AUTO_NEXT_MS - 100));
    // The result stays long enough to read.
    expect(screen.getByRole("button", { name: "下一句" })).toBeDefined();
    act(() => vi.advanceTimersByTime(100));
    expect(screen.getByText("第 2 / 2 句")).toBeDefined();
    expect(playSegment).toHaveBeenCalledTimes(1);
    expect(document.activeElement).toBe(input());

    // The last sentence waits for the learner to open the results.
    answer("we moved");
    act(() => vi.advanceTimersByTime(DICTATION_AUTO_NEXT_MS * 3));
    expect(screen.getByRole("button", { name: "查看結果" })).toBeDefined();
  });

  it("a skipped sentence moves on the same way", async () => {
    await renderAuto();
    fireEvent.click(screen.getByRole("button", { name: "開始練習" }));
    vi.useFakeTimers();
    fireEvent.click(screen.getByRole("button", { name: "跳過" }));
    fireEvent.click(screen.getByRole("button", { name: "確定跳過？" }));
    act(() => vi.advanceTimersByTime(DICTATION_AUTO_NEXT_MS));
    expect(screen.getByText("第 2 / 2 句")).toBeDefined();
  });

  it("pause stops the countdown; resume picks it up again", async () => {
    await renderAuto();
    fireEvent.click(screen.getByRole("button", { name: "開始練習" }));
    vi.useFakeTimers();
    answer("go home");
    fireEvent.click(screen.getByRole("button", { name: "暫停" }));
    act(() => vi.advanceTimersByTime(DICTATION_AUTO_NEXT_MS * 3));
    expect(screen.getByText("第 1 / 2 句")).toBeDefined();
    expect(screen.getByText(/已暫停/)).toBeDefined();
    fireEvent.click(screen.getByRole("button", { name: "繼續" }));
    act(() => vi.advanceTimersByTime(DICTATION_AUTO_NEXT_MS));
    expect(screen.getByText("第 2 / 2 句")).toBeDefined();
  });

  it("doesn't move on when the learner moved focus elsewhere (replay)", async () => {
    await renderAuto();
    fireEvent.click(screen.getByRole("button", { name: "開始練習" }));
    vi.useFakeTimers();
    answer("go home");
    const replayButton = screen.getByRole("button", { name: "重播" });
    replayButton.focus();
    fireEvent.click(replayButton);
    act(() => vi.advanceTimersByTime(DICTATION_AUTO_NEXT_MS * 3));
    expect(screen.getByText("第 1 / 2 句")).toBeDefined();
    fireEvent.click(screen.getByRole("button", { name: "下一句" }));
    expect(screen.getByText("第 2 / 2 句")).toBeDefined();
  });

  it("typing first counts as starting; pause keeps the next sentence quiet", async () => {
    await renderAuto();
    await userEvent.type(input(), "go");
    // A typed answer shows Submit instead of Start.
    expect(screen.getByRole("button", { name: "送出" })).toBeDefined();
    await userEvent.type(input(), " home{Enter}");
    fireEvent.click(screen.getByRole("button", { name: "暫停" }));
    playSegment.mockClear();
    fireEvent.click(screen.getByRole("button", { name: "下一句" }));
    expect(playSegment).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "繼續" }));
    expect(playSegment).toHaveBeenCalledTimes(1);
  });

  it("the switch on the page turns it off and is remembered on this device", async () => {
    await renderAuto();
    const toggle = screen.getByRole("checkbox", { name: /聽寫自動模式/ });
    expect((toggle as HTMLInputElement).checked).toBe(true);
    fireEvent.click(toggle);
    expect(localStorage.getItem(DICTATION_AUTO_KEY)).toBeNull();
    expect(screen.queryByRole("button", { name: "開始練習" })).toBeNull();
    fireEvent.click(toggle);
    expect(localStorage.getItem(DICTATION_AUTO_KEY)).toBe("on");
  });
});

describe("DictationSession pass target (D272)", () => {
  async function renderDay(
    day: 1 | 7,
    dictation: DictationPlan,
    rules?: PassRules,
  ) {
    const progress: Progress = {
      ...createProgress(video.id, "2026-10-20", dictation),
      ...(rules && { rules }),
    };
    renderWithIntl(
      <DictationSession
        video={video}
        day={day}
        title="聽寫"
        store={memoryStore(progress)}
      />,
    );
    await act(async () => {});
    return screen.getByTestId("pass-target").textContent;
  }

  const custom: PassRules = {
    dictationMin: 0.7,
    shadowingMin: 0.6,
    day7: { kind: "score", min: 0.9 },
  };

  it("Day 1 by default: answering every sentence finishes", async () => {
    const text = await renderDay(1, "both");
    expect(text).toContain("每句都作答即完成");
    expect(text).not.toContain("本週通過");
    expect(
      screen.getByRole("link", { name: "調整通關條件" }).getAttribute("href"),
    ).toBe("/videos/test-video#pass-rules");
  });

  it("Day 7 after a Day 1 dictation: beat Day 1", async () => {
    expect(await renderDay(7, "both")).toContain(
      "每句都作答即完成 · 本週通過：正確率比第 1 天進步",
    );
  });

  it("Day 7 as the only dictation: finishing passes", async () => {
    expect(await renderDay(7, "last")).toContain("本週通過：完成第 7 天");
  });

  it("custom rules: the minimum and the score to reach", async () => {
    expect(await renderDay(7, "last", custom)).toContain(
      "這次要達到 70% 才算完成 · 本週通過：正確率達到 90%",
    );
  });
});

describe("DictationSession replay after answering (D273)", () => {
  it("replays from the button while the feedback is showing", async () => {
    await renderSession();
    await userEvent.type(input(), "go home{Enter}");
    await userEvent.click(screen.getByRole("button", { name: "重播" }));
    expect(playSegment).toHaveBeenLastCalledWith(
      0.85,
      2.25,
      expect.any(Function),
    );
  });

  it("replays each sentence from the results, keeping the first answer's score", async () => {
    let done = startDictation(null, video.id, 1, 2, "2026-10-27");
    done = submitAnswer(done, 1, 0, "go home", video.sentences, "2026-10-27");
    done = submitAnswer(done, 1, 1, "x", video.sentences, "2026-10-27");
    const store = await renderSession(memoryStore(done));

    await userEvent.click(screen.getByRole("button", { name: "重播第 2 句" }));
    // Its answer and notes, and it plays by itself.
    expect(screen.getByText("你的答案")).toBeDefined();
    expect(screen.queryByRole("textbox")).toBeNull();
    expect(playSegment).toHaveBeenLastCalledWith(
      2.85,
      5.25,
      expect.any(Function),
    );
    await userEvent.click(screen.getByRole("button", { name: "重播" }));
    expect(playSegment).toHaveBeenCalledTimes(2);

    // Back to the results; nothing was saved again.
    await userEvent.click(screen.getByRole("button", { name: "查看結果" }));
    expect(screen.getByRole("heading", { name: "逐句回顧" })).toBeDefined();
    expect(store.saved()).toBe(done);
  });
});
