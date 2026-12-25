import { act, renderHook } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { PanelMessage } from "@/lib/extension";

const bridge = vi.hoisted(() => ({
  listener: null as ((message: PanelMessage) => void) | null,
  sent: [] as unknown[],
}));
vi.mock("@/components/extension/bridge", () => ({
  sendToPanel: (message: unknown) => {
    bridge.sent.push(message);
    return true;
  },
  onPanelMessage: (listener: (message: PanelMessage) => void) => {
    bridge.listener = listener;
    return () => {
      bridge.listener = null;
    };
  },
}));

import { useRemotePlayer } from "@/components/extension/useRemotePlayer";

function fromPanel(message: PanelMessage) {
  act(() => bridge.listener?.(message));
}

function play() {
  const view = renderHook(() => useRemotePlayer("9G5hE_tJIpA"));
  const onEnd = vi.fn();
  const onStop = vi.fn();
  act(() => view.result.current.playSegment(1, 4, onEnd, onStop));
  const request = (bridge.sent.at(-1) as { type: string; request: number })
    .request;
  fromPanel({ type: "player:playing", request });
  return { view, onEnd, onStop, request };
}

describe("useRemotePlayer (D305)", () => {
  beforeEach(() => {
    bridge.sent = [];
  });

  it("a pause in the tab keeps the sentence; resumed, it ends as usual", () => {
    const { view, onEnd, onStop, request } = play();
    fromPanel({ type: "player:paused", request });
    expect(view.result.current).toMatchObject({
      isPlaying: false,
      paused: true,
    });
    expect(onStop).not.toHaveBeenCalled();
    fromPanel({ type: "player:resumed", request });
    expect(view.result.current).toMatchObject({
      isPlaying: true,
      paused: false,
    });
    fromPanel({ type: "player:ended", request });
    expect(onEnd).toHaveBeenCalledOnce();
    expect(view.result.current.paused).toBe(false);
  });

  it("the video taken elsewhere: the sentence stops, never ends", () => {
    const { view, onEnd, onStop, request } = play();
    fromPanel({ type: "player:paused", request });
    fromPanel({ type: "player:stopped", request });
    expect(onStop).toHaveBeenCalledOnce();
    expect(onEnd).not.toHaveBeenCalled();
    expect(view.result.current).toMatchObject({
      isPlaying: false,
      paused: false,
    });
    // A late "ended" for it is ignored.
    fromPanel({ type: "player:ended", request });
    expect(onEnd).not.toHaveBeenCalled();
  });

  it("ignores a pause for another sentence", () => {
    const { view, request } = play();
    fromPanel({ type: "player:paused", request: request + 1 });
    expect(view.result.current.paused).toBe(false);
  });
});
