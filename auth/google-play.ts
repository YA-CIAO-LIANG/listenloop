import { createSign, timingSafeEqual } from "node:crypto";
import { getAdminSupabase } from "./admin";
import { supabasePaymentStore } from "./payments";
import { applyPaymentEvent, type PaymentStore } from "@/lib/payments/apply";
import {
  parsePlayNotice,
  planFromProductId,
  PLAY_PACKAGE,
  PLAY_PROVIDER_ID,
  readPlaySubscription,
  type PlaySubscription,
} from "@/lib/payments/google-play";

/**
 * Google Play Billing on the server (D311). Everything an account gets is
 * read from Google's Android Publisher API with the purchase token, never
 * taken from the app or a notice: the app only says "I bought this", and
 * Pub/Sub's Real-time developer notifications only say "look again".
 *
 * Set in Vercel (Production):
 * - GOOGLE_PLAY_SERVICE_ACCOUNT: the service account's JSON key, with
 *   access to the app in Play Console ("View financial data" and "Manage
 *   orders and subscriptions").
 * - GOOGLE_PLAY_RTDN_TOKEN: a long random string, also in the Pub/Sub
 *   push URL (…/payments/google-play?token=…).
 * - TWA_PACKAGE_NAME: the app's package (D178), app.listenloop.twa.
 */
export type PlayConfig = {
  clientEmail: string;
  privateKey: string;
  packageName: string;
  noticeToken: string;
};

export function playConfig(
  env: Record<string, string | undefined> = process.env,
): PlayConfig | null {
  const raw = env.GOOGLE_PLAY_SERVICE_ACCOUNT?.trim();
  const noticeToken = env.GOOGLE_PLAY_RTDN_TOKEN?.trim() ?? "";
  if (!raw || noticeToken.length < 24) return null;
  try {
    const key = JSON.parse(raw) as {
      client_email?: unknown;
      private_key?: unknown;
    };
    if (
      typeof key.client_email !== "string" ||
      typeof key.private_key !== "string"
    ) {
      return null;
    }
    return {
      clientEmail: key.client_email,
      privateKey: key.private_key,
      packageName: env.TWA_PACKAGE_NAME?.trim() || PLAY_PACKAGE,
      noticeToken,
    };
  } catch {
    return null;
  }
}

/** Whether the app may offer buying with Google Play. */
export const playBillingEnabled = (
  env: Record<string, string | undefined> = process.env,
): boolean => playConfig(env) !== null;

type Fetch = typeof fetch;

const TOKEN_URL = "https://oauth2.googleapis.com/token";
const SCOPE = "https://www.googleapis.com/auth/androidpublisher";
const API = "https://androidpublisher.googleapis.com/androidpublisher/v3";

const base64url = (value: string | Buffer) =>
  Buffer.from(value).toString("base64url");

/** A signed service-account assertion (OAuth 2.0 JWT bearer grant). */
export function serviceAccountAssertion(config: PlayConfig, now: Date): string {
  const iat = Math.floor(now.getTime() / 1000);
  const header = base64url(JSON.stringify({ alg: "RS256", typ: "JWT" }));
  const claims = base64url(
    JSON.stringify({
      iss: config.clientEmail,
      scope: SCOPE,
      aud: TOKEN_URL,
      iat,
      exp: iat + 3600,
    }),
  );
  const signer = createSign("RSA-SHA256");
  signer.update(`${header}.${claims}`);
  return `${header}.${claims}.${base64url(signer.sign(config.privateKey))}`;
}

let cached: { token: string; until: number; email: string } | null = null;

async function accessToken(
  config: PlayConfig,
  fetcher: Fetch,
  now: Date,
): Promise<string> {
  if (
    cached &&
    cached.email === config.clientEmail &&
    cached.until > now.getTime()
  ) {
    return cached.token;
  }
  const response = await fetcher(TOKEN_URL, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
      assertion: serviceAccountAssertion(config, now),
    }),
  });
  if (!response.ok) throw new Error(`play token ${response.status}`);
  const body = (await response.json()) as {
    access_token?: string;
    expires_in?: number;
  };
  if (!body.access_token) throw new Error("play token missing");
  cached = {
    token: body.access_token,
    email: config.clientEmail,
    // A minute early, so a token never expires mid-request.
    until: now.getTime() + ((body.expires_in ?? 3600) - 60) * 1000,
  };
  return body.access_token;
}

export type PlayApi = {
  getSubscription(purchaseToken: string): Promise<PlaySubscription | null>;
  acknowledge(productId: string, purchaseToken: string): Promise<void>;
};

/** The Android Publisher API calls we use. */
export function playApi(
  config: PlayConfig,
  fetcher: Fetch = fetch,
  clock: () => Date = () => new Date(),
): PlayApi {
  const app = `${API}/applications/${encodeURIComponent(config.packageName)}`;
  const authorized = async (url: string, init: RequestInit = {}) =>
    fetcher(url, {
      ...init,
      headers: {
        ...init.headers,
        authorization: `Bearer ${await accessToken(config, fetcher, clock())}`,
      },
    });
  return {
    async getSubscription(purchaseToken) {
      const response = await authorized(
        `${app}/purchases/subscriptionsv2/tokens/${encodeURIComponent(purchaseToken)}`,
      );
      // 400/404/410: not a purchase of this app (or long gone).
      if ([400, 404, 410].includes(response.status)) return null;
      if (!response.ok) throw new Error(`play get ${response.status}`);
      return (await response.json()) as PlaySubscription;
    },
    async acknowledge(productId, purchaseToken) {
      const response = await authorized(
        `${app}/purchases/subscriptions/${encodeURIComponent(productId)}/tokens/${encodeURIComponent(purchaseToken)}:acknowledge`,
        { method: "POST", headers: { "content-type": "application/json" } },
      );
      if (!response.ok) throw new Error(`play acknowledge ${response.status}`);
    },
  };
}

/** Which account a purchase token belongs to. */
export interface PlayTokenStore {
  ownerOf(purchaseToken: string): Promise<string | null>;
  remember(
    purchaseToken: string,
    userId: string,
    productId: string,
  ): Promise<void>;
}

export type ConfirmResult =
  | { ok: true }
  | { ok: false; reason: "invalid" | "pending" | "taken" | "failed" };

/**
 * The app's "I bought this" (D311): read the purchase back from Google;
 * if it's one of our plans and paid, tie the token to this account,
 * apply it, and acknowledge it (Play refunds a purchase left
 * unacknowledged for three days).
 */
export async function confirmPurchase(
  deps: { api: PlayApi; tokens: PlayTokenStore; payments: PaymentStore },
  userId: string,
  productId: string,
  purchaseToken: string,
  now: Date,
): Promise<ConfirmResult> {
  if (!planFromProductId(productId)) return { ok: false, reason: "invalid" };
  const owner = await deps.tokens.ownerOf(purchaseToken);
  if (owner && owner !== userId) return { ok: false, reason: "taken" };
  const purchase = await deps.api.getSubscription(purchaseToken);
  if (!purchase) return { ok: false, reason: "invalid" };
  const reading = readPlaySubscription(userId, purchase, now);
  if (!reading) return { ok: false, reason: "pending" };
  if (reading.productId !== productId) return { ok: false, reason: "invalid" };
  if (!owner) await deps.tokens.remember(purchaseToken, userId, productId);
  for (const event of reading.events) {
    const result = await applyPaymentEvent(
      deps.payments,
      PLAY_PROVIDER_ID,
      event,
    );
    if (!result.ok) return { ok: false, reason: "failed" };
  }
  if (!reading.acknowledged) {
    await deps.api.acknowledge(productId, purchaseToken);
  }
  return { ok: true };
}

/** The ?token= of a push, compared in constant time. */
export function noticeTokenMatches(
  config: PlayConfig,
  given: string | null,
): boolean {
  if (!given) return false;
  const a = Buffer.from(given);
  const b = Buffer.from(config.noticeToken);
  return a.length === b.length && timingSafeEqual(a, b);
}

/**
 * A Real-time developer notification (D311). 200 tells Pub/Sub it's
 * handled (also for a token we don't know yet: the app's confirm applies
 * it); 500 makes Pub/Sub send it again later.
 */
export async function handleNotice(
  deps: { api: PlayApi; tokens: PlayTokenStore; payments: PaymentStore },
  config: PlayConfig,
  body: string,
  now: Date,
): Promise<{ status: number; body: string }> {
  const notice = parsePlayNotice(body, config.packageName);
  if (!notice) return { status: 400, body: "not a notice for this app" };
  if (notice.kind === "test") return { status: 200, body: "test" };
  const userId = await deps.tokens.ownerOf(notice.purchaseToken);
  if (!userId) return { status: 200, body: "unknown token" };
  try {
    if (notice.kind === "voided") {
      await applyPaymentEvent(deps.payments, PLAY_PROVIDER_ID, {
        id: `voided:${notice.orderId}`,
        occurredAt: now.toISOString(),
        test: false,
        type: "payment.refunded",
        paymentId: notice.orderId,
      });
    }
    // Whatever happened, the subscription's state now decides the plan.
    const purchase = await deps.api.getSubscription(notice.purchaseToken);
    const reading = purchase
      ? readPlaySubscription(userId, purchase, now)
      : null;
    for (const event of reading?.events ?? []) {
      const result = await applyPaymentEvent(
        deps.payments,
        PLAY_PROVIDER_ID,
        event,
      );
      if (!result.ok) return { status: 500, body: result.reason };
    }
    return { status: 200, body: "applied" };
  } catch (error) {
    console.error(`[google-play] notice: ${String(error)}`);
    return { status: 500, body: "failed" };
  }
}

/** The token store and payment store on the database (server only). */
export function playDeps(config: PlayConfig) {
  const admin = getAdminSupabase();
  if (!admin) return null;
  const tokens: PlayTokenStore = {
    async ownerOf(purchaseToken) {
      const { data, error } = await admin
        .from("play_purchases")
        .select("user_id")
        .eq("purchase_token", purchaseToken)
        .maybeSingle();
      if (error) throw new Error(error.message);
      return data?.user_id ?? null;
    },
    async remember(purchaseToken, userId, productId) {
      const { error } = await admin.from("play_purchases").upsert(
        {
          purchase_token: purchaseToken,
          user_id: userId,
          product_id: productId,
        },
        { onConflict: "purchase_token", ignoreDuplicates: true },
      );
      if (error) throw new Error(error.message);
    },
  };
  return {
    api: playApi(config),
    tokens,
    payments: supabasePaymentStore(admin),
  };
}
