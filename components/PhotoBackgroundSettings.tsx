"use client";

import { useFormatter, useTranslations } from "next-intl";
import {
  useEffect,
  useId,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import {
  finishPhotoUpload,
  listPhotoBackgrounds,
  removePhotoBackground,
  startPhotoUpload,
  type PhotoBackground,
  type PhotoList,
} from "@/app/account/photo-actions";
import { recordIntent } from "@/app/intent-actions";
import { formatPrice } from "@/lib/payments/pricing";
import {
  LOOK_APPLIED_EVENT,
  SETTINGS_EVENT,
  settingsChanged,
} from "@/lib/personal-settings";
import {
  PHOTO_BACKGROUND_PRICE,
  PHOTO_SOURCE_MAX_BYTES,
} from "@/lib/photo-background";
import {
  cachePhoto,
  preparePhoto,
  readPhotoChoice,
  writePhotoChoice,
  type PreparedPhoto,
} from "@/lib/photo-background-browser";
import { loadBrowserSupabase } from "@/lib/supabase/browser";
import { WALLPAPERS_BUCKET } from "@/lib/supabase/config";
import { Button } from "./Button";
import { Dialog } from "./Dialog";

/** What the browser does, injected in tests. */
export type PhotoBrowser = {
  prepare: (file: Blob) => Promise<PreparedPhoto | null>;
  upload: (path: string, token: string, photo: Blob) => Promise<boolean>;
};

async function uploadPhoto(path: string, token: string, photo: Blob) {
  const supabase = await loadBrowserSupabase().catch(() => null);
  if (!supabase) return false;
  const { error } = await supabase.storage
    .from(WALLPAPERS_BUCKET)
    .uploadToSignedUrl(path, token, photo, {
      contentType: "image/jpeg",
      cacheControl: "31536000",
    });
  return !error;
}

// The photo in use on this device: the server renders "none".
function subscribe(listener: () => void) {
  window.addEventListener(SETTINGS_EVENT, listener);
  window.addEventListener(LOOK_APPLIED_EVENT, listener);
  return () => {
    window.removeEventListener(SETTINGS_EVENT, listener);
    window.removeEventListener(LOOK_APPLIED_EVENT, listener);
  };
}
const chosenId = () => readPhotoChoice()?.id ?? null;

const BROWSER: PhotoBrowser = { prepare: preparePhoto, upload: uploadPhoto };

type Status =
  | "idle"
  | "working"
  | "added"
  | "unreadable"
  | "too-big"
  | "no-slot"
  | "failed";

/**
 * Photo backgrounds (D309), under the themes in the account settings:
 * the account's photos to choose from (or none), adding one when the
 * account may (each purchase is a place for one photo, kept for good;
 * admins add freely), and removing one. Until payments open, buying a
 * place is a fake door that records interest, like the animated themes.
 */
export function PhotoBackgroundSettings({
  browser = BROWSER,
}: {
  browser?: PhotoBrowser;
}) {
  const t = useTranslations("backgrounds.photo");
  const format = useFormatter();
  const inputId = useId();
  const input = useRef<HTMLInputElement>(null);
  const [list, setList] = useState<PhotoList | null | undefined>(undefined);
  const chosen = useSyncExternalStore(subscribe, chosenId, () => null);
  const [status, setStatus] = useState<Status>("idle");
  const [confirming, setConfirming] = useState<string | null>(null);
  const [offer, setOffer] = useState(false);
  const [joined, setJoined] = useState(false);

  useEffect(() => {
    let cancelled = false;
    listPhotoBackgrounds()
      .then((value) => {
        if (!cancelled) setList(value);
      })
      .catch(() => {
        if (!cancelled) setList(null);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const price = formatPrice(
    PHOTO_BACKGROUND_PRICE.amount,
    PHOTO_BACKGROUND_PRICE.currency,
    (value) => format.number(value),
  );

  function choose(photo: PhotoBackground | null) {
    writePhotoChoice(
      photo ? { id: photo.id, light: photo.light, dark: photo.dark } : null,
    );
    settingsChanged();
  }

  async function add(file: File) {
    if (file.size > PHOTO_SOURCE_MAX_BYTES) {
      setStatus("too-big");
      return;
    }
    setStatus("working");
    const prepared = await browser.prepare(file).catch(() => null);
    if (!prepared) {
      setStatus("unreadable");
      return;
    }
    const start = await startPhotoUpload(prepared.photo.size).catch(() => null);
    if (!start?.ok) {
      setStatus(
        start?.reason === "no-slot" || start?.reason === "too-big"
          ? start.reason
          : "failed",
      );
      return;
    }
    if (!(await browser.upload(start.path, start.token, prepared.photo))) {
      setStatus("failed");
      return;
    }
    const done = await finishPhotoUpload({
      path: start.path,
      light: prepared.light,
      dark: prepared.dark,
    }).catch(() => null);
    if (!done?.ok) {
      setStatus(done?.reason === "no-slot" ? "no-slot" : "failed");
      return;
    }
    await cachePhoto(done.photo.id, prepared.photo);
    setList((current) =>
      current
        ? {
            ...current,
            photos: [...current.photos, done.photo],
            left: current.left === null ? null : current.left - 1,
            canAdd: current.left === null || current.left > 1,
          }
        : current,
    );
    choose(done.photo);
    setStatus("added");
  }

  async function remove(photo: PhotoBackground) {
    setConfirming(null);
    const { ok } = await removePhotoBackground(photo.id).catch(() => ({
      ok: false,
    }));
    if (!ok) {
      setStatus("failed");
      return;
    }
    if (chosen === photo.id) choose(null);
    setList((current) =>
      current
        ? {
            ...current,
            photos: current.photos.filter((p) => p.id !== photo.id),
            left: current.left === null ? null : current.left + 1,
            canAdd: true,
          }
        : current,
    );
  }

  function openOffer() {
    setOffer(true);
    setJoined(false);
    void recordIntent({
      step: "unlock_click",
      item: "bg-photo",
      source: "background-unlock",
    });
  }

  function join() {
    setJoined(true);
    void recordIntent({
      step: "waitlist_join",
      item: "bg-photo",
      source: "background-unlock",
    });
  }

  const messages: Partial<Record<Status, string>> = {
    working: t("working"),
    added: t("added"),
    unreadable: t("unreadable"),
    "too-big": t("tooBig"),
    "no-slot": t("noSlot"),
    failed: t("failed"),
  };
  const message = messages[status];

  return (
    <section
      id="photo-backgrounds"
      className="mt-16 scroll-mt-8 border-t border-line pt-8"
    >
      <h2 className="font-display text-h2">{t("title")}</h2>
      <p className="mt-2 max-w-reading text-supporting text-ink-muted">
        {t("intro", { price })}
      </p>

      {list === undefined && (
        <p role="status" className="mt-4 text-ink-muted">
          {t("loading")}
        </p>
      )}
      {list === null && (
        <p className="mt-4 text-ink-muted">{t("unavailable")}</p>
      )}

      {list && (
        <>
          <fieldset className="mt-6">
            <legend className="sr-only">{t("choose")}</legend>
            <ul className="grid grid-cols-2 gap-4 sm:grid-cols-3">
              <li>
                <label className="flex h-full cursor-pointer flex-col gap-2 rounded-base border border-line p-3 has-[:checked]:border-accent has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-focus">
                  <span className="bg-swatch rounded-sm aspect-video border border-line" />
                  <span className="flex items-center gap-2">
                    <input
                      type="radio"
                      name="photo-background"
                      checked={chosen === null}
                      onChange={() => choose(null)}
                      className="sr-only"
                    />
                    <span>{t("none")}</span>
                    {chosen === null && (
                      <span className="text-metadata text-accent-ink">
                        {t("inUse")}
                      </span>
                    )}
                  </span>
                </label>
              </li>
              {list.photos.map((photo, i) => (
                <li key={photo.id} className="flex flex-col gap-2">
                  <label className="flex cursor-pointer flex-col gap-2 rounded-base border border-line p-3 has-[:checked]:border-accent has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-focus">
                    {/* eslint-disable-next-line @next/next/no-img-element -- a signed, private URL */}
                    <img
                      src={photo.url}
                      alt={t("photoLabel", { n: i + 1 })}
                      className="rounded-sm aspect-video w-full object-cover"
                    />
                    <span className="flex items-center gap-2">
                      <input
                        type="radio"
                        name="photo-background"
                        checked={chosen === photo.id}
                        onChange={() => choose(photo)}
                        className="sr-only"
                      />
                      <span>{t("photoLabel", { n: i + 1 })}</span>
                      {chosen === photo.id && (
                        <span className="text-metadata text-accent-ink">
                          {t("inUse")}
                        </span>
                      )}
                    </span>
                  </label>
                  {confirming === photo.id ? (
                    <div className="flex flex-wrap gap-2">
                      <Button variant="secondary" onClick={() => remove(photo)}>
                        {t("confirmRemove")}
                      </Button>
                      <Button
                        variant="ghost"
                        onClick={() => setConfirming(null)}
                      >
                        {t("cancel")}
                      </Button>
                    </div>
                  ) : (
                    <Button
                      variant="ghost"
                      onClick={() => setConfirming(photo.id)}
                      aria-label={t("removeLabel", { n: i + 1 })}
                    >
                      {t("remove")}
                    </Button>
                  )}
                </li>
              ))}
            </ul>
          </fieldset>

          <div className="mt-6 flex flex-wrap items-center gap-x-4 gap-y-2">
            {list.canAdd ? (
              <>
                <input
                  ref={input}
                  id={inputId}
                  type="file"
                  accept="image/*"
                  className="sr-only"
                  onChange={(event) => {
                    const file = event.target.files?.[0];
                    event.target.value = "";
                    if (file) void add(file);
                  }}
                />
                <Button
                  variant="primary"
                  disabled={status === "working"}
                  onClick={() => input.current?.click()}
                >
                  {t("add")}
                </Button>
                {list.left !== null && (
                  <span className="text-supporting text-ink-muted">
                    {t("left", { n: list.left })}
                  </span>
                )}
              </>
            ) : (
              <Button variant="primary" onClick={openOffer}>
                {t("buy", { price })}
              </Button>
            )}
          </div>
          {message && (
            <p
              role={
                status === "working" || status === "added" ? "status" : "alert"
              }
              className={`mt-3 text-supporting ${
                status === "added"
                  ? "text-success"
                  : status === "working"
                    ? "text-ink-muted"
                    : "text-error"
              }`}
            >
              {message}
            </p>
          )}
          <p className="mt-4 max-w-reading text-metadata text-ink-muted">
            {t("note")}
          </p>
        </>
      )}

      {offer && (
        <Dialog title={t("offerTitle")} onClose={() => setOffer(false)}>
          <p>{t("offerBody", { price })}</p>
          {joined && (
            <p role="status" className="text-success">
              <span aria-hidden="true">✓ </span>
              {t("offerJoined")}
            </p>
          )}
          <div className="flex flex-wrap gap-3">
            {!joined && (
              <Button variant="primary" onClick={join}>
                {t("offerJoin")}
              </Button>
            )}
            <Button variant="ghost" onClick={() => setOffer(false)}>
              {t("offerClose")}
            </Button>
          </div>
        </Dialog>
      )}
    </section>
  );
}
