import type { Hex } from "./backgrounds";
import { contrast, over } from "./theme-contrast";

/**
 * A photo of the learner's own as the page's background (D309). Each
 * purchase (PHOTO_BACKGROUND_PRICE, once) is a place for one photo, kept
 * for good in the account; its photo can be swapped for another. Admins
 * add them freely. The browser shrinks and re-encodes
 * the photo before it's uploaded (which also drops its EXIF data, GPS
 * included), so only a modest JPEG is stored, in a private bucket.
 *
 * The photo sits under a wash of the page's own ground color, as strong
 * as that photo needs: `scrimFor` looks at the photo shrunk to a small
 * grid (each cell about what the blurred background shows in one spot)
 * and picks the lightest wash with which every text color still passes
 * WCAG AA on every cell, in the light and the dark scheme.
 */
export const PHOTO_BACKGROUND_PRICE = { amount: 80, currency: "TWD" } as const;

/** The longest edge kept, in pixels, and the JPEG quality. */
export const PHOTO_MAX_EDGE = 1920;
export const PHOTO_QUALITY = 0.82;
/** The largest upload the bucket takes (the shrunk photo is far below). */
export const PHOTO_MAX_BYTES = 3 * 1024 * 1024;
/** The largest photo a learner may choose, before it's shrunk. */
export const PHOTO_SOURCE_MAX_BYTES = 25 * 1024 * 1024;

export { PHOTO_BACKGROUND_KEY } from "./photo-background-key";

/** The photo in use: its id and the washes it needs. */
export type PhotoChoice = { id: string; light: number; dark: number };

/** A stored photo's path: `<user id>/<uuid>.jpg`. */
export const PHOTO_PATH = /^[0-9a-f-]{36}\/[0-9a-f-]{36}\.jpg$/;

const UUID = /^[0-9a-f-]{36}$/;

export function parsePhotoChoice(raw: unknown): PhotoChoice | null {
  let value = raw;
  if (typeof raw === "string") {
    try {
      value = JSON.parse(raw);
    } catch {
      return null;
    }
  }
  if (!value || typeof value !== "object") return null;
  const { id, light, dark } = value as Record<string, unknown>;
  const wash = (n: unknown) =>
    typeof n === "number" && n >= SCRIM_MIN && n <= SCRIM_MAX;
  if (typeof id !== "string" || !UUID.test(id)) return null;
  if (!wash(light) || !wash(dark)) return null;
  return { id, light: light as number, dark: dark as number };
}

/** The size a photo is shrunk to, keeping its shape. */
export function fitWithin(
  width: number,
  height: number,
  max = PHOTO_MAX_EDGE,
): { width: number; height: number } {
  const scale = Math.min(1, max / Math.max(width, height));
  return {
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale)),
  };
}

/** Whether another photo may be added: admins always; others per purchase. */
export function photoSlots({
  admin,
  bought,
  saved,
}: {
  admin: boolean;
  bought: number;
  saved: number;
}): { canAdd: boolean; left: number | null } {
  if (admin) return { canAdd: true, left: null };
  const left = Math.max(0, bought - saved);
  return { canAdd: left > 0, left };
}

/** The default theme's ground and text colors (app/globals.css). */
export const PHOTO_SCHEMES = {
  light: {
    ground: "#fafaf8",
    texts: ["#141414", "#5c5c5c", "#a63d09"],
  },
  dark: {
    ground: "#121212",
    texts: ["#f2f2f0", "#a3a3a0", "#ff8f52"],
  },
} as const satisfies Record<string, { ground: Hex; texts: readonly Hex[] }>;

/** The wash's weakest and strongest cover of the photo. */
export const SCRIM_MIN = 0.55;
export const SCRIM_MAX = 0.97;
/** AA for body text, with a margin for what the grid smooths over. */
const TARGET = 4.5 * 1.08;

/**
 * The lightest wash of `ground` over the photo's cells (hex colors of the
 * shrunk photo) that keeps every text color at TARGET or better.
 */
export function scrimFor(
  cells: readonly Hex[],
  scheme: { ground: Hex; texts: readonly Hex[] },
): number {
  const passes = (alpha: number) =>
    cells.every((cell) => {
      const shown = over({ color: scheme.ground, alpha }, cell);
      return scheme.texts.every((text) => contrast(text, shown) >= TARGET);
    });
  // Whole hundredths, from light to strong.
  for (let n = Math.round(SCRIM_MIN * 100); n < SCRIM_MAX * 100; n += 1) {
    if (passes(n / 100)) return n / 100;
  }
  return SCRIM_MAX;
}

/** Both schemes' washes for a photo's cells. */
export function scrimsFor(cells: readonly Hex[]): {
  light: number;
  dark: number;
} {
  return {
    light: scrimFor(cells, PHOTO_SCHEMES.light),
    dark: scrimFor(cells, PHOTO_SCHEMES.dark),
  };
}

/** Pixel data (RGBA) as hex colors, one per pixel. */
export function cellsOf(data: ArrayLike<number>): Hex[] {
  const cells: Hex[] = [];
  for (let i = 0; i + 3 < data.length; i += 4) {
    cells.push(
      `#${[data[i], data[i + 1], data[i + 2]]
        .map((v) => v.toString(16).padStart(2, "0"))
        .join("")}` as Hex,
    );
  }
  return cells;
}
