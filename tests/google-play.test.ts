import { generateKeyPairSync, createVerify } from "node:crypto";
import { describe, expect, it, vi } from "vitest";
import {
  confirmPurchase,
  handleNotice,
  noticeTokenMatches,
  playApi,
  playConfig,
  serviceAccountAssertion,
  type PlayApi,
  type PlayConfig,
  type PlayTokenStore,
} from "@/auth/google-play";
import { applyPaymentEvent, type PaymentStore } from "@/lib/payments/apply";
import {
  isPurchaseToken,
  parsePlayNotice,
  planFromProductId,
  playProductId,
  playSubscriptionsUrl,
  readPlaySubscription,
  statusFromState,
  subscriptionIdFromOrder,
  type PlaySubscription,
} from "@/lib/payments/google-play";

const NOW = new Date("2026-12-27T00:00:00Z");
const TOKEN = "tok_" + "a".repeat(40);
const PACKAGE = "app.listenloop.twa";
const { privateKey, publicKey } = generateKeyPairSync("rsa", {
  modulusLength: 2048,
});
const PEM = privateKey.export({ type: "pkcs8", format: "pem" }).toString();
const config: PlayConfig = {
  clientEmail: "play@example.iam.gserviceaccount.com",
  privateKey: PEM,
  packageName: PACKAGE,
  noticeToken: "n".repeat(32),
};

const purchase = (extra: Partial<PlaySubscription> = {}): PlaySubscription => ({
  subscriptionState: "SUBSCRIPTION_STATE_ACTIVE",
  latestOrderId: "GPA.1234-5678-9012-34567",
  acknowledgementState: "ACKNOWLEDGEMENT_STATE_PENDING",
  lineItems: [
    {
      productId: "listening_plus_month",
      expiryTime: "2027-01-27T00:00:00Z",
      autoRenewingPlan: { autoRenewEnabled: true },
    },
  ],
  ...extra,
});

/** A PaymentStore in memory. */
function memoryPayments() {
  const events = new Set<string>();
  const subs = new Map<
    string,
    Parameters<PaymentStore["saveSubscription"]>[0]
  >();
  const plans = new Map<string, string>();
  const payments = new Map<string, { status: string; amount: number }>();
  const store: PaymentStore = {
    async claimEvent(p, id) {
      if (events.has(`${p}:${id}`)) return false;
      events.add(`${p}:${id}`);
      return true;
    },
    async releaseEvent(p, id) {
      events.delete(`${p}:${id}`);
    },
    async getSubscription(userId) {
      const row = subs.get(userId);
      return row
        ? {
            status: row.status,
            updatedAt: row.updatedAt,
            subscriptionId: row.subscriptionId,
          }
        : null;
    },
    async saveSubscription(row) {
      subs.set(row.userId, row);
    },
    async setPlan(userId, plan) {
      plans.set(userId, plan);
    },
    async savePayment(row) {
      if (!payments.has(row.paymentId)) {
        payments.set(row.paymentId, { status: "paid", amount: row.amount });
      }
    },
    async markRefunded(_p, id) {
      const row = payments.get(id);
      if (!row) return false;
      row.status = "refunded";
      return true;
    },
  };
  return { store, subs, plans, payments };
}

function memoryTokens(): PlayTokenStore & { rows: Map<string, string> } {
  const rows = new Map<string, string>();
  return {
    rows,
    async ownerOf(token) {
      return rows.get(token) ?? null;
    },
    async remember(token, userId) {
      if (!rows.has(token)) rows.set(token, userId);
    },
  };
}

function fakeApi(current: PlaySubscription | null): PlayApi & {
  acknowledged: string[];
  set(next: PlaySubscription | null): void;
} {
  let state = current;
  const acknowledged: string[] = [];
  return {
    acknowledged,
    set: (next) => (state = next),
    getSubscription: async () => state,
    acknowledge: async (productId, token) => {
      acknowledged.push(`${productId}:${token}`);
    },
  };
}

describe("Play product ids (D311)", () => {
  it("names one subscription per plan and period, and reads it back", () => {
    const id = playProductId({ line: "all", tier: "plus", interval: "year" });
    expect(id).toBe("all_plus_year");
    expect(planFromProductId(id)).toEqual({
      line: "all",
      tier: "plus",
      interval: "year",
    });
    expect(planFromProductId("all_plus")).toBeNull();
    expect(planFromProductId("all_gold_month")).toBeNull();
    expect(planFromProductId("photo_background")).toBeNull();
  });

  it("links to the app's subscriptions in the Play Store", () => {
    expect(playSubscriptionsUrl()).toBe(
      "https://play.google.com/store/account/subscriptions?package=app.listenloop.twa",
    );
  });

  it("knows a purchase token's shape", () => {
    expect(isPurchaseToken(TOKEN)).toBe(true);
    expect(isPurchaseToken("short")).toBe(false);
    expect(isPurchaseToken("has spaces in it but long enough")).toBe(false);
    expect(isPurchaseToken(42)).toBe(false);
  });
});

describe("Play states in ours", () => {
  it("pays while active, in grace, on hold, or canceled until expiry", () => {
    const later = "2027-01-01T00:00:00Z";
    const earlier = "2026-12-01T00:00:00Z";
    expect(statusFromState("SUBSCRIPTION_STATE_ACTIVE", later, NOW)).toBe(
      "active",
    );
    expect(
      statusFromState("SUBSCRIPTION_STATE_IN_GRACE_PERIOD", later, NOW),
    ).toBe("active");
    expect(statusFromState("SUBSCRIPTION_STATE_ON_HOLD", later, NOW)).toBe(
      "past_due",
    );
    expect(statusFromState("SUBSCRIPTION_STATE_CANCELED", later, NOW)).toBe(
      "active",
    );
    expect(statusFromState("SUBSCRIPTION_STATE_CANCELED", earlier, NOW)).toBe(
      "expired",
    );
    expect(statusFromState("SUBSCRIPTION_STATE_EXPIRED", earlier, NOW)).toBe(
      "expired",
    );
    expect(
      statusFromState("SUBSCRIPTION_STATE_PENDING", later, NOW),
    ).toBeNull();
  });

  it("strips the renewal suffix from an order id", () => {
    expect(subscriptionIdFromOrder("GPA.1234-5678-9012-34567..3")).toBe(
      "GPA.1234-5678-9012-34567",
    );
  });
});

describe("readPlaySubscription", () => {
  it("is a subscription with its plan, and a payment for the order", () => {
    const reading = readPlaySubscription("user-1", purchase(), NOW)!;
    expect(reading.plan).toBe("listening-plus");
    expect(reading.acknowledged).toBe(false);
    const [sub, pay] = reading.events;
    expect(sub).toMatchObject({
      type: "subscription.updated",
      status: "active",
      interval: "month",
      plan: "listening-plus",
      cancelAtPeriodEnd: false,
      test: false,
      subscriptionId: "GPA.1234-5678-9012-34567",
    });
    expect(pay).toMatchObject({
      type: "payment.succeeded",
      paymentId: "GPA.1234-5678-9012-34567",
      amount: 149,
      currency: "TWD",
    });
  });

  it("marks license testers' purchases as tests", () => {
    const reading = readPlaySubscription(
      "user-1",
      purchase({ testPurchase: {} }),
      NOW,
    )!;
    expect(reading.events.every((e) => e.test)).toBe(true);
  });

  it("sees turning off renewal as a new state", () => {
    const on = readPlaySubscription("u", purchase(), NOW)!.events[0];
    const off = readPlaySubscription(
      "u",
      purchase({
        lineItems: [
          {
            productId: "listening_plus_month",
            expiryTime: "2027-01-27T00:00:00Z",
            autoRenewingPlan: { autoRenewEnabled: false },
          },
        ],
      }),
      NOW,
    )!.events[0];
    expect(off.id).not.toBe(on.id);
    expect(off).toMatchObject({ cancelAtPeriodEnd: true });
  });

  it("has no payment once expired, and nothing for pending or unknown", () => {
    const expired = readPlaySubscription(
      "u",
      purchase({
        subscriptionState: "SUBSCRIPTION_STATE_EXPIRED",
        lineItems: [
          {
            productId: "listening_plus_month",
            expiryTime: "2026-12-01T00:00:00Z",
          },
        ],
      }),
      NOW,
    )!;
    expect(expired.events.map((e) => e.type)).toEqual(["subscription.updated"]);
    expect(
      readPlaySubscription(
        "u",
        purchase({ subscriptionState: "SUBSCRIPTION_STATE_PENDING" }),
        NOW,
      ),
    ).toBeNull();
    expect(
      readPlaySubscription(
        "u",
        purchase({
          lineItems: [
            { productId: "other", expiryTime: "2027-01-01T00:00:00Z" },
          ],
        }),
        NOW,
      ),
    ).toBeNull();
  });
});

describe("parsePlayNotice", () => {
  const push = (notice: object) =>
    JSON.stringify({
      message: { data: Buffer.from(JSON.stringify(notice)).toString("base64") },
    });

  it("reads subscription, voided, and test notices for this app", () => {
    expect(
      parsePlayNotice(
        push({
          packageName: PACKAGE,
          subscriptionNotification: {
            purchaseToken: TOKEN,
            subscriptionId: "all_plus_month",
            notificationType: 2,
          },
        }),
        PACKAGE,
      ),
    ).toEqual({
      kind: "subscription",
      purchaseToken: TOKEN,
      productId: "all_plus_month",
    });
    expect(
      parsePlayNotice(
        push({
          packageName: PACKAGE,
          voidedPurchaseNotification: {
            purchaseToken: TOKEN,
            orderId: "GPA.1",
          },
        }),
        PACKAGE,
      ),
    ).toEqual({ kind: "voided", purchaseToken: TOKEN, orderId: "GPA.1" });
    expect(
      parsePlayNotice(
        push({ packageName: PACKAGE, testNotification: {} }),
        PACKAGE,
      ),
    ).toEqual({ kind: "test" });
  });

  it("ignores another app's notices and garbage", () => {
    expect(
      parsePlayNotice(
        push({ packageName: "com.other", testNotification: {} }),
        PACKAGE,
      ),
    ).toBeNull();
    expect(parsePlayNotice("not json", PACKAGE)).toBeNull();
    expect(
      parsePlayNotice(JSON.stringify({ message: {} }), PACKAGE),
    ).toBeNull();
  });
});

describe("playConfig", () => {
  const key = JSON.stringify({
    client_email: config.clientEmail,
    private_key: PEM,
  });
  it("needs the service account and a long notice token", () => {
    expect(playConfig({})).toBeNull();
    expect(
      playConfig({
        GOOGLE_PLAY_SERVICE_ACCOUNT: key,
        GOOGLE_PLAY_RTDN_TOKEN: "short",
      }),
    ).toBeNull();
    expect(
      playConfig({
        GOOGLE_PLAY_SERVICE_ACCOUNT: "{bad",
        GOOGLE_PLAY_RTDN_TOKEN: "n".repeat(32),
      }),
    ).toBeNull();
    expect(
      playConfig({
        GOOGLE_PLAY_SERVICE_ACCOUNT: key,
        GOOGLE_PLAY_RTDN_TOKEN: "n".repeat(32),
      }),
    ).toMatchObject({ packageName: PACKAGE, clientEmail: config.clientEmail });
  });

  it("compares the notice token exactly", () => {
    expect(noticeTokenMatches(config, "n".repeat(32))).toBe(true);
    expect(noticeTokenMatches(config, "n".repeat(31))).toBe(false);
    expect(noticeTokenMatches(config, null)).toBe(false);
  });
});

describe("the Android Publisher API calls", () => {
  it("signs a service-account assertion Google can verify", () => {
    const [header, claims, signature] = serviceAccountAssertion(
      config,
      NOW,
    ).split(".");
    const verifier = createVerify("RSA-SHA256");
    verifier.update(`${header}.${claims}`);
    expect(
      verifier.verify(publicKey, Buffer.from(signature, "base64url")),
    ).toBe(true);
    expect(
      JSON.parse(Buffer.from(claims, "base64url").toString()),
    ).toMatchObject({
      iss: config.clientEmail,
      scope: "https://www.googleapis.com/auth/androidpublisher",
      aud: "https://oauth2.googleapis.com/token",
    });
  });

  it("gets a token once, then reads and acknowledges purchases", async () => {
    const fetcher = vi.fn(
      async (url: string | URL | Request, init?: RequestInit) => {
        const href = String(url);
        if (href.startsWith("https://oauth2.googleapis.com/token")) {
          return Response.json({ access_token: "access-1", expires_in: 3600 });
        }
        expect((init?.headers as Record<string, string>).authorization).toBe(
          "Bearer access-1",
        );
        if (href.includes("subscriptionsv2/tokens/missing")) {
          return new Response("", { status: 410 });
        }
        if (href.endsWith(":acknowledge")) return new Response("{}");
        return Response.json(purchase());
      },
    );
    const api = playApi(
      { ...config, clientEmail: "other@example.iam.gserviceaccount.com" },
      fetcher as unknown as typeof fetch,
      () => NOW,
    );
    expect(await api.getSubscription(TOKEN)).toMatchObject({
      latestOrderId: "GPA.1234-5678-9012-34567",
    });
    expect(await api.getSubscription("missing")).toBeNull();
    await api.acknowledge("all_plus_month", TOKEN);
    const urls = fetcher.mock.calls.map(([url]) => String(url));
    expect(urls.filter((u) => u.includes("oauth2"))).toHaveLength(1);
    expect(urls.at(-1)).toBe(
      `https://androidpublisher.googleapis.com/androidpublisher/v3/applications/${PACKAGE}/purchases/subscriptions/all_plus_month/tokens/${TOKEN}:acknowledge`,
    );
  });
});

describe("confirmPurchase", () => {
  it("puts the plan on the account, records the payment, and acknowledges", async () => {
    const payments = memoryPayments();
    const tokens = memoryTokens();
    const api = fakeApi(purchase());
    const deps = { api, tokens, payments: payments.store };
    expect(
      await confirmPurchase(deps, "user-1", "listening_plus_month", TOKEN, NOW),
    ).toEqual({ ok: true });
    expect(payments.plans.get("user-1")).toBe("listening-plus");
    expect(payments.payments.get("GPA.1234-5678-9012-34567")).toMatchObject({
      amount: 149,
    });
    expect(tokens.rows.get(TOKEN)).toBe("user-1");
    expect(api.acknowledged).toEqual([`listening_plus_month:${TOKEN}`]);
    // Confirming again changes nothing and pays nothing twice.
    expect(
      await confirmPurchase(deps, "user-1", "listening_plus_month", TOKEN, NOW),
    ).toEqual({ ok: true });
    expect(payments.payments.size).toBe(1);
  });

  it("refuses another account's token, a pending purchase, and a wrong product", async () => {
    const tokens = memoryTokens();
    tokens.rows.set(TOKEN, "someone-else");
    const deps = {
      api: fakeApi(purchase()),
      tokens,
      payments: memoryPayments().store,
    };
    expect(
      await confirmPurchase(deps, "user-1", "listening_plus_month", TOKEN, NOW),
    ).toEqual({ ok: false, reason: "taken" });

    const fresh = {
      api: fakeApi(
        purchase({ subscriptionState: "SUBSCRIPTION_STATE_PENDING" }),
      ),
      tokens: memoryTokens(),
      payments: memoryPayments().store,
    };
    expect(
      await confirmPurchase(
        fresh,
        "user-1",
        "listening_plus_month",
        TOKEN,
        NOW,
      ),
    ).toEqual({ ok: false, reason: "pending" });
    expect(
      await confirmPurchase(fresh, "user-1", "all_pro_month", TOKEN, NOW),
    ).toEqual({ ok: false, reason: "pending" });

    const wrong = {
      api: fakeApi(purchase()),
      tokens: memoryTokens(),
      payments: memoryPayments().store,
    };
    expect(
      await confirmPurchase(wrong, "user-1", "all_pro_month", TOKEN, NOW),
    ).toEqual({ ok: false, reason: "invalid" });
    expect(
      await confirmPurchase(wrong, "user-1", "nonsense", TOKEN, NOW),
    ).toEqual({ ok: false, reason: "invalid" });
    const gone = {
      api: fakeApi(null),
      tokens: memoryTokens(),
      payments: memoryPayments().store,
    };
    expect(
      await confirmPurchase(gone, "user-1", "listening_plus_month", TOKEN, NOW),
    ).toEqual({ ok: false, reason: "invalid" });
  });
});

describe("handleNotice", () => {
  const push = (notice: object) =>
    JSON.stringify({
      message: {
        data: Buffer.from(
          JSON.stringify({ packageName: PACKAGE, ...notice }),
        ).toString("base64"),
      },
    });
  const renewal = push({
    subscriptionNotification: {
      purchaseToken: TOKEN,
      subscriptionId: "listening_plus_month",
    },
  });

  it("reads the purchase again and applies renewals and expiry", async () => {
    const payments = memoryPayments();
    const tokens = memoryTokens();
    const api = fakeApi(purchase());
    const deps = { api, tokens, payments: payments.store };
    await confirmPurchase(deps, "user-1", "listening_plus_month", TOKEN, NOW);

    api.set(purchase({ latestOrderId: "GPA.1234-5678-9012-34567..0" }));
    expect(
      (
        await handleNotice(
          deps,
          config,
          renewal,
          new Date("2027-01-27T00:00:01Z"),
        )
      ).status,
    ).toBe(200);
    expect(payments.payments.has("GPA.1234-5678-9012-34567..0")).toBe(true);

    api.set(
      purchase({
        subscriptionState: "SUBSCRIPTION_STATE_EXPIRED",
        lineItems: [
          {
            productId: "listening_plus_month",
            expiryTime: "2027-02-27T00:00:00Z",
          },
        ],
      }),
    );
    await handleNotice(deps, config, renewal, new Date("2027-03-01T00:00:00Z"));
    expect(payments.plans.get("user-1")).toBe("free");
  });

  it("refunds a voided order", async () => {
    const payments = memoryPayments();
    const tokens = memoryTokens();
    const api = fakeApi(purchase());
    const deps = { api, tokens, payments: payments.store };
    await confirmPurchase(deps, "user-1", "listening_plus_month", TOKEN, NOW);
    const voided = push({
      voidedPurchaseNotification: {
        purchaseToken: TOKEN,
        orderId: "GPA.1234-5678-9012-34567",
      },
    });
    expect((await handleNotice(deps, config, voided, NOW)).status).toBe(200);
    expect(payments.payments.get("GPA.1234-5678-9012-34567")?.status).toBe(
      "refunded",
    );
  });

  it("answers 200 for unknown tokens and tests, 400 for junk, 500 to be sent again", async () => {
    const deps = {
      api: fakeApi(purchase()),
      tokens: memoryTokens(),
      payments: memoryPayments().store,
    };
    expect((await handleNotice(deps, config, renewal, NOW)).body).toBe(
      "unknown token",
    );
    expect(
      (await handleNotice(deps, config, push({ testNotification: {} }), NOW))
        .status,
    ).toBe(200);
    expect((await handleNotice(deps, config, "junk", NOW)).status).toBe(400);
    deps.tokens.rows.set(TOKEN, "user-1");
    deps.api.getSubscription = async () => {
      throw new Error("google down");
    };
    vi.spyOn(console, "error").mockImplementation(() => {});
    expect((await handleNotice(deps, config, renewal, NOW)).status).toBe(500);
  });
});

describe("an old subscription ending (D311)", () => {
  it("doesn't end the account's newer one", async () => {
    const payments = memoryPayments();
    const base = {
      occurredAt: NOW.toISOString(),
      test: false,
      userId: "u",
      interval: "month" as const,
      periodEnd: "2027-01-27T00:00:00Z",
      cancelAtPeriodEnd: false,
    };
    await applyPaymentEvent(payments.store, "google-play", {
      ...base,
      id: "new",
      type: "subscription.updated",
      subscriptionId: "GPA.new",
      status: "active",
      plan: "pro",
    });
    const result = await applyPaymentEvent(payments.store, "google-play", {
      ...base,
      id: "old",
      occurredAt: new Date(NOW.getTime() + 1000).toISOString(),
      type: "subscription.updated",
      subscriptionId: "GPA.old",
      status: "expired",
    });
    expect(result).toEqual({ ok: true, outcome: "stale" });
    expect(payments.plans.get("u")).toBe("pro");
  });
});
