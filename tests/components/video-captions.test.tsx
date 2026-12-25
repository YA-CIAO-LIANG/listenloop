import { act, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

const sent = vi.hoisted(() => [] as unknown[]);
vi.mock("@/components/extension/bridge", () => ({
  sendToPanel: (message: unknown) => {
    sent.push(message);
    return true;
  },
  onPanelMessage: () => () => {},
}));

import { ShadowingCaptions } from "@/components/extension/VideoCaptions";
import { renderWithIntl } from "../render";

const lines = [
  {
    start: 1,
    end: 3,
    en: "Go home.",
    zh: "回家。",
    vocab: [{ word: "home", pos: "n.", zh: "家" }],
  },
];

type Captions = {
  type: string;
  lines: { en: string | null; zh: string | null }[];
};
const last = () => sent.at(-1) as Captions;

describe("captions on the video while shadowing", () => {
  beforeEach(() => {
    sent.length = 0;
    window.localStorage.clear();
  });

  it("sends the sentences, the way the learner picks, and takes them off", async () => {
    const view = renderWithIntl(
      <ShadowingCaptions youtubeId="9G5hE_tJIpA" lines={lines} />,
    );
    expect(last()).toMatchObject({
      type: "captions:set",
      lines: [{ en: "Go home.", zh: "回家。" }],
    });
    // English only, for listening first.
    await userEvent.click(screen.getByRole("radio", { name: "只有英文" }));
    expect(last().lines[0]).toMatchObject({ en: "Go home.", zh: null });
    act(() => view.unmount());
    expect(last()).toMatchObject({ type: "captions:set", lines: [] });
  });
});
