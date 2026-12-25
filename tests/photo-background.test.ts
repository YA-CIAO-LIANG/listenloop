import { describe, expect, it } from "vitest";
import type { Hex } from "@/lib/backgrounds";
import {
  cellsOf,
  fitWithin,
  parsePhotoChoice,
  PHOTO_SCHEMES,
  photoSlots,
  SCRIM_MAX,
  SCRIM_MIN,
  scrimFor,
  scrimsFor,
} from "@/lib/photo-background";
import { contrast, over } from "@/lib/theme-contrast";

const passes = (cells: Hex[], scheme: keyof typeof PHOTO_SCHEMES) => {
  const { ground, texts } = PHOTO_SCHEMES[scheme];
  const alpha = scrimFor(cells, PHOTO_SCHEMES[scheme]);
  return cells.every((cell) =>
    texts.every(
      (text) => contrast(text, over({ color: ground, alpha }, cell)) >= 4.5,
    ),
  );
};

describe("photo backgrounds (D309)", () => {
  it("shrinks to the longest edge, keeping the shape", () => {
    expect(fitWithin(4032, 3024)).toEqual({ width: 1920, height: 1440 });
    expect(fitWithin(3024, 4032)).toEqual({ width: 1440, height: 1920 });
    expect(fitWithin(800, 600)).toEqual({ width: 800, height: 600 });
  });

  it("lets admins add freely and others once per purchase", () => {
    expect(photoSlots({ admin: true, bought: 0, saved: 9 })).toEqual({
      canAdd: true,
      left: null,
    });
    expect(photoSlots({ admin: false, bought: 0, saved: 0 })).toEqual({
      canAdd: false,
      left: 0,
    });
    expect(photoSlots({ admin: false, bought: 2, saved: 1 })).toEqual({
      canAdd: true,
      left: 1,
    });
  });

  it("washes a dark photo more in light mode, and a light one in dark mode", () => {
    const black: Hex[] = ["#000000", "#101010"];
    const white: Hex[] = ["#ffffff", "#f0f0f0"];
    expect(scrimFor(black, PHOTO_SCHEMES.light)).toBeGreaterThan(
      scrimFor(white, PHOTO_SCHEMES.light),
    );
    expect(scrimFor(white, PHOTO_SCHEMES.dark)).toBeGreaterThan(
      scrimFor(black, PHOTO_SCHEMES.dark),
    );
  });

  it("keeps every text color at AA on every part of the photo", () => {
    const busy: Hex[] = [
      "#000000",
      "#ffffff",
      "#ff0000",
      "#00ff00",
      "#0000ff",
      "#808080",
      "#ffcc00",
      "#3366ff",
    ];
    for (const scheme of ["light", "dark"] as const) {
      expect(passes(busy, scheme)).toBe(true);
    }
    const { light, dark } = scrimsFor(busy);
    for (const n of [light, dark]) {
      expect(n).toBeGreaterThanOrEqual(SCRIM_MIN);
      expect(n).toBeLessThanOrEqual(SCRIM_MAX);
    }
  });

  it("reads pixels as colors", () => {
    expect(cellsOf([255, 0, 16, 255, 1, 2, 3, 255])).toEqual([
      "#ff0010",
      "#010203",
    ]);
  });

  it("accepts only a well-formed saved choice", () => {
    const id = "0b5e2a8c-1111-4222-8333-944455556666";
    expect(
      parsePhotoChoice(JSON.stringify({ id, light: 0.8, dark: 0.7 })),
    ).toEqual({ id, light: 0.8, dark: 0.7 });
    expect(parsePhotoChoice("{")).toBeNull();
    expect(parsePhotoChoice({ id: "../x", light: 0.8, dark: 0.7 })).toBeNull();
    expect(parsePhotoChoice({ id, light: 0.1, dark: 0.7 })).toBeNull();
  });
});
