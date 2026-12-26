import {
  cellsOf,
  fitWithin,
  parsePhotoChoice,
  PHOTO_BACKGROUND_KEY,
  PHOTO_QUALITY,
  scrimsFor,
  type PhotoChoice,
} from "./photo-background";

/**
 * The browser's side of photo backgrounds (D309): shrinking a photo,
 * measuring the wash it needs, keeping it on the device, and putting it
 * on the page.
 */

const CACHE = "ll-photo-bg";
const cacheKey = (id: string) => `/__photo-bg/${id}`;

export function readPhotoChoice(): PhotoChoice | null {
  try {
    return parsePhotoChoice(localStorage.getItem(PHOTO_BACKGROUND_KEY));
  } catch {
    return null;
  }
}

/** Saves (or clears, with null) the photo in use on this device. */
export function writePhotoChoice(choice: PhotoChoice | null) {
  try {
    if (choice) {
      localStorage.setItem(PHOTO_BACKGROUND_KEY, JSON.stringify(choice));
    } else {
      localStorage.removeItem(PHOTO_BACKGROUND_KEY);
    }
  } catch {
    // Not remembered; it still changes on this page.
  }
}

async function openCache(): Promise<Cache | null> {
  try {
    return "caches" in window ? await caches.open(CACHE) : null;
  } catch {
    return null;
  }
}

/** Keeps a photo on this device, so pages show it without a download. */
export async function cachePhoto(id: string, photo: Blob) {
  const cache = await openCache();
  await cache
    ?.put(
      cacheKey(id),
      new Response(photo, { headers: { "Content-Type": "image/jpeg" } }),
    )
    .catch(() => {});
}

/**
 * The photo from this device's cache, or downloaded from `signedUrl()`
 * (and kept); null when neither works.
 */
export async function loadPhoto(
  id: string,
  signedUrl: (id: string) => Promise<string | null>,
): Promise<Blob | null> {
  const cache = await openCache();
  const hit = await cache?.match(cacheKey(id)).catch(() => undefined);
  if (hit) return hit.blob();
  const url = await signedUrl(id).catch(() => null);
  if (!url) return null;
  const response = await fetch(url).catch(() => null);
  if (!response?.ok) return null;
  const photo = await response.blob();
  await cachePhoto(id, photo);
  return photo;
}

/** Puts the photo's washes (and the photo, when given) on <html>. */
export function showPhoto(
  root: HTMLElement,
  choice: PhotoChoice | null,
  objectUrl: string | null,
) {
  if (!choice) {
    root.removeAttribute("data-photo");
    root.style.removeProperty("--ll-photo");
    root.style.removeProperty("--ll-photo-scrim-light");
    root.style.removeProperty("--ll-photo-scrim-dark");
    return;
  }
  // The theme's texture and colors step aside: the washes were measured
  // against the default ground and text colors.
  root.setAttribute("data-photo", "");
  root.removeAttribute("data-bg");
  root.removeAttribute("data-accent");
  root.style.setProperty("--ll-photo-scrim-light", String(choice.light));
  root.style.setProperty("--ll-photo-scrim-dark", String(choice.dark));
  if (objectUrl) root.style.setProperty("--ll-photo", `url("${objectUrl}")`);
  else root.style.removeProperty("--ll-photo");
}

export type PreparedPhoto = {
  photo: Blob;
  light: number;
  dark: number;
};

/**
 * Shrinks a chosen image to a JPEG (drawing it again drops its EXIF
 * data, GPS included) and measures the washes it needs. Null when the
 * browser can't read it.
 */
export async function preparePhoto(file: Blob): Promise<PreparedPhoto | null> {
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
  } catch {
    return null;
  }
  const size = fitWithin(bitmap.width, bitmap.height);
  const canvas = document.createElement("canvas");
  canvas.width = size.width;
  canvas.height = size.height;
  const context = canvas.getContext("2d");
  if (!context) return null;
  context.drawImage(bitmap, 0, 0, size.width, size.height);
  bitmap.close();
  // About what the blurred, cover-fitted background shows in one spot.
  const grid = fitWithin(size.width, size.height, 64);
  const small = document.createElement("canvas");
  small.width = grid.width;
  small.height = grid.height;
  const smallContext = small.getContext("2d");
  if (!smallContext) return null;
  smallContext.drawImage(canvas, 0, 0, grid.width, grid.height);
  const cells = cellsOf(
    smallContext.getImageData(0, 0, grid.width, grid.height).data,
  );
  const photo = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob(resolve, "image/jpeg", PHOTO_QUALITY),
  );
  if (!photo) return null;
  return { photo, ...scrimsFor(cells) };
}
