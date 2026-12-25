import { render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { CalendarTooltip, shiftIntoView } from "@/components/CalendarTooltip";

/** A calendar day's tooltip stays inside the window (D296). */
describe("shiftIntoView", () => {
  it("leaves a box that fits where it is", () => {
    expect(shiftIntoView({ left: 20, right: 276 }, 400)).toBe(0);
  });

  it("moves a box crossing the right edge left, 8px from it", () => {
    // The rightmost day of a 400px window: centred, it ends at 480.
    expect(shiftIntoView({ left: 224, right: 480 }, 400)).toBe(-88);
  });

  it("moves a box crossing the left edge right", () => {
    expect(shiftIntoView({ left: -40, right: 216 }, 400)).toBe(48);
  });

  it("keeps the left side in view when the box is wider than the room", () => {
    expect(shiftIntoView({ left: 100, right: 500 }, 300)).toBe(-92);
  });
});

describe("CalendarTooltip", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("shifts itself before paint when it would cross the edge", () => {
    vi.spyOn(document.documentElement, "clientWidth", "get").mockReturnValue(
      400,
    );
    vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockReturnValue({
      left: 224,
      right: 480,
      top: 0,
      bottom: 100,
      width: 256,
      height: 100,
      x: 224,
      y: 0,
      toJSON: () => ({}),
    });
    render(
      <CalendarTooltip id="tip" testId="tip">
        Day
      </CalendarTooltip>,
    );
    const tip = screen.getByRole("tooltip");
    expect(tip.id).toBe("tip");
    expect(tip.style.marginLeft).toBe("-88px");
  });

  it("stays centred when it fits", () => {
    vi.spyOn(document.documentElement, "clientWidth", "get").mockReturnValue(
      1280,
    );
    vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockReturnValue({
      left: 500,
      right: 756,
      top: 0,
      bottom: 100,
      width: 256,
      height: 100,
      x: 500,
      y: 0,
      toJSON: () => ({}),
    });
    render(<CalendarTooltip id="tip">Day</CalendarTooltip>);
    expect(screen.getByRole("tooltip").style.marginLeft).toBe("");
  });
});
