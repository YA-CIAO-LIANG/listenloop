"use server";

import { cookies } from "next/headers";

/** Supabase's session cookies: "sb-<project>-auth-token", maybe in parts. */
const SESSION_COOKIE = /^sb-[\w-]+-auth-token(\.\d+)?$/;

/**
 * The session cookies, for the page in the extension's side panel (D280).
 * There the browser sends the site's cookies with requests but hides them
 * from the page's script (a frame in another site's page), so the
 * browser's Supabase client, which syncs progress to the account, asks for
 * them here. They are the same cookies the page's script reads in its own
 * tab; a server action answers only this site's pages.
 */
export async function sessionCookies(): Promise<
  { name: string; value: string }[]
> {
  return (await cookies())
    .getAll()
    .filter((cookie) => SESSION_COOKIE.test(cookie.name))
    .map(({ name, value }) => ({ name, value }));
}
