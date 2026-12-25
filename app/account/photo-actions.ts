"use server";

import { getAdminSupabase } from "@/auth/admin";
import { allowAction } from "@/auth/rate-limit";
import { getSignedInUser } from "@/auth/session";
import {
  PHOTO_MAX_BYTES,
  PHOTO_PATH,
  photoSlots,
  SCRIM_MAX,
  SCRIM_MIN,
} from "@/lib/photo-background";
import { WALLPAPERS_BUCKET } from "@/lib/supabase/config";

/**
 * Photo backgrounds (D309): the account's photos, adding one (a signed
 * upload URL, then saving it once the file is there), and removing one.
 * Every write goes through here with the service role, after checking
 * who's asking and what they may add.
 */
export type PhotoBackground = {
  id: string;
  /** A signed URL, good for an hour. */
  url: string;
  light: number;
  dark: number;
};

export type PhotoList = {
  photos: PhotoBackground[];
  canAdd: boolean;
  /** Photos still to add from purchases; null for admins (no limit). */
  left: number | null;
};

const URL_SECONDS = 3600;

async function context() {
  const user = await getSignedInUser();
  const admin = getAdminSupabase();
  if (!user || !admin) return null;
  if (!(await allowAction("photo", user.id))) return null;
  return { user, admin };
}

async function slotsFor(
  admin: NonNullable<ReturnType<typeof getAdminSupabase>>,
  user: { id: string; role: string },
) {
  const [{ count: bought }, { count: saved }] = await Promise.all([
    admin
      .from("photo_background_credits")
      .select("id", { count: "exact", head: true })
      .eq("user_id", user.id),
    admin
      .from("photo_backgrounds")
      .select("id", { count: "exact", head: true })
      .eq("user_id", user.id),
  ]);
  return photoSlots({
    admin: user.role === "admin",
    bought: bought ?? 0,
    saved: saved ?? 0,
  });
}

export async function listPhotoBackgrounds(): Promise<PhotoList | null> {
  const ctx = await context();
  if (!ctx) return null;
  const { user, admin } = ctx;
  const { data } = await admin
    .from("photo_backgrounds")
    .select("id, path, scrim_light, scrim_dark")
    .eq("user_id", user.id)
    .order("created_at");
  const rows = data ?? [];
  const signed = rows.length
    ? await admin.storage.from(WALLPAPERS_BUCKET).createSignedUrls(
        rows.map((r) => r.path),
        URL_SECONDS,
      )
    : { data: [] };
  const urls = new Map(
    (signed.data ?? []).map((s) => [s.path, s.signedUrl] as const),
  );
  const slots = await slotsFor(admin, user);
  return {
    photos: rows.flatMap((r) => {
      const url = urls.get(r.path);
      return url
        ? [
            {
              id: r.id,
              url,
              light: Number(r.scrim_light),
              dark: Number(r.scrim_dark),
            },
          ]
        : [];
    }),
    ...slots,
  };
}

/** A fresh signed URL for one of the account's photos; null if not theirs. */
export async function photoBackgroundUrl(id: unknown): Promise<string | null> {
  if (typeof id !== "string") return null;
  const ctx = await context();
  if (!ctx) return null;
  const { data } = await ctx.admin
    .from("photo_backgrounds")
    .select("path")
    .eq("id", id)
    .eq("user_id", ctx.user.id)
    .maybeSingle();
  if (!data) return null;
  const { data: signed } = await ctx.admin.storage
    .from(WALLPAPERS_BUCKET)
    .createSignedUrl(data.path, URL_SECONDS);
  return signed?.signedUrl ?? null;
}

export type StartUpload =
  | { ok: true; path: string; token: string }
  | { ok: false; reason: "signed-out" | "no-slot" | "too-big" | "failed" };

/** Step 1: may this account add a photo of `bytes`? Then where to put it. */
export async function startPhotoUpload(bytes: unknown): Promise<StartUpload> {
  const ctx = await context();
  if (!ctx) return { ok: false, reason: "signed-out" };
  const size = Number(bytes);
  if (!Number.isFinite(size) || size <= 0 || size > PHOTO_MAX_BYTES) {
    return { ok: false, reason: "too-big" };
  }
  if (!(await slotsFor(ctx.admin, ctx.user)).canAdd) {
    return { ok: false, reason: "no-slot" };
  }
  const path = `${ctx.user.id}/${crypto.randomUUID()}.jpg`;
  const { data, error } = await ctx.admin.storage
    .from(WALLPAPERS_BUCKET)
    .createSignedUploadUrl(path);
  if (error || !data) return { ok: false, reason: "failed" };
  return { ok: true, path: data.path, token: data.token };
}

export type FinishUpload =
  | { ok: true; photo: PhotoBackground }
  | { ok: false; reason: "signed-out" | "no-slot" | "failed" };

/** Step 2: the file is uploaded; keep it (checked again: slots, owner, file). */
export async function finishPhotoUpload(input: {
  path: unknown;
  light: unknown;
  dark: unknown;
}): Promise<FinishUpload> {
  const ctx = await context();
  if (!ctx) return { ok: false, reason: "signed-out" };
  const { user, admin } = ctx;
  const path = typeof input.path === "string" ? input.path : "";
  const wash = (n: unknown) =>
    typeof n === "number" && n >= SCRIM_MIN && n <= SCRIM_MAX
      ? Math.round(n * 100) / 100
      : null;
  const light = wash(input.light);
  const dark = wash(input.dark);
  if (
    !PHOTO_PATH.test(path) ||
    !path.startsWith(`${user.id}/`) ||
    light === null ||
    dark === null
  ) {
    return { ok: false, reason: "failed" };
  }
  const remove = () => admin.storage.from(WALLPAPERS_BUCKET).remove([path]);
  if (!(await slotsFor(admin, user)).canAdd) {
    await remove();
    return { ok: false, reason: "no-slot" };
  }
  // The file must be there (and within the bucket's limits).
  const [folder, name] = path.split("/");
  const { data: files } = await admin.storage
    .from(WALLPAPERS_BUCKET)
    .list(folder, { search: name, limit: 1 });
  if (!files?.some((f) => f.name === name)) {
    return { ok: false, reason: "failed" };
  }
  const { data, error } = await admin
    .from("photo_backgrounds")
    .insert({
      user_id: user.id,
      path,
      scrim_light: light,
      scrim_dark: dark,
    })
    .select("id")
    .single();
  if (error || !data) {
    await remove();
    return { ok: false, reason: "failed" };
  }
  const { data: signed } = await admin.storage
    .from(WALLPAPERS_BUCKET)
    .createSignedUrl(path, URL_SECONDS);
  return {
    ok: true,
    photo: { id: data.id, url: signed?.signedUrl ?? "", light, dark },
  };
}

/**
 * Removes one of the account's photos. Its place stays the account's:
 * each purchase is a place for one photo, kept for good, whose photo can
 * be swapped for another (D309).
 */
export async function removePhotoBackground(
  id: unknown,
): Promise<{ ok: boolean }> {
  if (typeof id !== "string") return { ok: false };
  const ctx = await context();
  if (!ctx) return { ok: false };
  const { data } = await ctx.admin
    .from("photo_backgrounds")
    .delete()
    .eq("id", id)
    .eq("user_id", ctx.user.id)
    .select("path")
    .maybeSingle();
  if (!data) return { ok: false };
  await ctx.admin.storage.from(WALLPAPERS_BUCKET).remove([data.path]);
  return { ok: true };
}
