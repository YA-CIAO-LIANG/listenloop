"use client";

import { useEffect } from "react";
import { photoBackgroundUrl } from "@/app/account/photo-actions";
import { LOOK_APPLIED_EVENT, SETTINGS_EVENT } from "@/lib/personal-settings";
import {
  loadPhoto,
  readPhotoChoice,
  showPhoto,
} from "@/lib/photo-background-browser";

/**
 * Puts the learner's photo background (D309) on every page: from this
 * device's cache, or downloaded once through a signed URL. The <head>
 * script already marked the page (`data-photo`), so the theme's texture
 * never flashes; the photo fades in when it's ready.
 */
export function PhotoBackdrop() {
  useEffect(() => {
    let objectUrl: string | null = null;
    let run = 0;
    const apply = async () => {
      const mine = ++run;
      const root = document.documentElement;
      const choice = readPhotoChoice();
      showPhoto(root, choice, null);
      if (!choice) return;
      const photo = await loadPhoto(choice.id, photoBackgroundUrl);
      if (mine !== run || !photo) return;
      const next = URL.createObjectURL(photo);
      showPhoto(root, choice, next);
      if (objectUrl) URL.revokeObjectURL(objectUrl);
      objectUrl = next;
    };
    const update = () => void apply();
    update();
    window.addEventListener(SETTINGS_EVENT, update);
    window.addEventListener(LOOK_APPLIED_EVENT, update);
    window.addEventListener("storage", update);
    return () => {
      run += 1;
      window.removeEventListener(SETTINGS_EVENT, update);
      window.removeEventListener(LOOK_APPLIED_EVENT, update);
      window.removeEventListener("storage", update);
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, []);
  return null;
}
