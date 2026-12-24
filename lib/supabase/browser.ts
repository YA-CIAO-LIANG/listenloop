import type { SupabaseClient } from "@supabase/supabase-js";
import { extensionParentOrigin } from "../extension";
import { supabaseConfig } from "./config";
import type { Database } from "./database.types";

export type Supabase = SupabaseClient<Database>;

let client: Promise<Supabase> | null = null;

/**
 * The Supabase client for Client Components (one per page load; the
 * session lives in cookies shared with the server), or null when accounts
 * aren't configured. Loaded on first use, not with every page (D120): the
 * library is the largest script the site has, and a signed-out visitor
 * only needs it to sign in. Rejects when the script can't be loaded.
 */
export function loadBrowserSupabase(): Promise<Supabase | null> {
  if (!supabaseConfig) return Promise.resolve(null);
  const { url, publishableKey } = supabaseConfig;
  client ??= import("@supabase/ssr").then(({ createBrowserClient }) =>
    createBrowserClient<Database>(
      url,
      publishableKey,
      extensionParentOrigin() ? { cookies: sidePanelCookies() } : undefined,
    ),
  );
  // Offline when it's first needed: forget the failure, so a later try
  // loads it again.
  return client.catch((error: unknown) => {
    client = null;
    throw error;
  });
}

/**
 * In the extension's side panel (D280) the page's script can't read the
 * site's cookies, though the browser still sends them: the session comes
 * from the server once, and token refreshes are kept on this page (the
 * server refreshes the cookies on every page load anyway).
 */
function sidePanelCookies() {
  let jar: Promise<Map<string, string>> | null = null;
  const load = () =>
    (jar ??= import("@/app/ext/actions")
      .then(({ sessionCookies }) => sessionCookies())
      .then((list) => new Map(list.map(({ name, value }) => [name, value])))
      .catch(() => new Map<string, string>()));
  return {
    async getAll() {
      return [...(await load())].map(([name, value]) => ({ name, value }));
    },
    async setAll(list: { name: string; value: string }[]) {
      const cookies = await load();
      for (const { name, value } of list) {
        if (value) cookies.set(name, value);
        else cookies.delete(name);
      }
    },
  };
}

/** Whether accounts are configured, without loading the client. */
export const accountsConfigured = supabaseConfig !== null;
