import {
  accountPlanFor,
  isPlanLine,
  type PaidAccountPlan,
  type PlanLine,
} from "../plans";
import {
  isBillingInterval,
  isPaidPlan,
  PLAN_PRICES,
  type BillingInterval,
  type PaidPlan,
} from "./pricing";
import type { PaymentEvent, SubscriptionStatus } from "./types";

/**
 * Google Play Billing (D311): the Android app (a Trusted Web Activity,
 * D178) sells the plans through Google Play, as Play's policy requires
 * for digital goods bought in an app. This file is the pure part: product
 * ids, and turning what Google says into our PaymentEvents. The network
 * part (service account, Android Publisher API) is auth/google-play.ts.
 *
 * In Play Console every plan and period is its own subscription, id
 * "<line>_<tier>_<month|year>" (all_plus_month, listening_pro_year…),
 * with one auto-renewing base plan priced as lib/payments/pricing.ts
 * says. One base plan each, because the app's Digital Goods API buys a
 * subscription by its id and can't choose among base plans.
 */
export const PLAY_BILLING_METHOD = "https://play.google.com/billing";
export const PLAY_PROVIDER_ID = "google-play";

/** The app's package (D178); its Play subscriptions page links to it. */
export const PLAY_PACKAGE = "app.listenloop.twa";

/** Where people cancel or change a Play subscription. */
export const playSubscriptionsUrl = (packageName = PLAY_PACKAGE): string =>
  `https://play.google.com/store/account/subscriptions?package=${encodeURIComponent(packageName)}`;

export type PlayPlan = {
  line: PlanLine;
  tier: PaidPlan;
  interval: BillingInterval;
};

/** The Play subscription id for a plan and period. */
export const playProductId = ({ line, tier, interval }: PlayPlan): string =>
  `${line}_${tier}_${interval}`;

/** The plan and period a Play subscription id stands for, or null. */
export function planFromProductId(productId: string): PlayPlan | null {
  const match = /^([a-z]+)_([a-z]+)_([a-z]+)$/.exec(productId);
  if (!match) return null;
  const [, line, tier, interval] = match;
  return isPlanLine(line) && isPaidPlan(tier) && isBillingInterval(interval)
    ? { line, tier, interval }
    : null;
}

/**
 * The part of Android Publisher's SubscriptionPurchaseV2 we read
 * (purchases.subscriptionsv2.get).
 */
export type PlaySubscription = {
  subscriptionState?: string;
  latestOrderId?: string;
  startTime?: string;
  acknowledgementState?: string;
  /** Present only for license testers' purchases: no real money. */
  testPurchase?: object;
  linkedPurchaseToken?: string;
  lineItems?: {
    productId?: string;
    expiryTime?: string;
    autoRenewingPlan?: { autoRenewEnabled?: boolean };
  }[];
};

/**
 * Play's subscription states in ours: active and in its grace period are
 * paid; on hold (the card keeps failing, Play still retries) is past due
 * — still paid, as with any provider (D85); canceled stays paid until it
 * expires; everything else is expired.
 */
export function statusFromState(
  state: string | undefined,
  expiry: string | undefined,
  now: Date,
): SubscriptionStatus | null {
  switch (state) {
    case "SUBSCRIPTION_STATE_ACTIVE":
    case "SUBSCRIPTION_STATE_IN_GRACE_PERIOD":
      return "active";
    case "SUBSCRIPTION_STATE_ON_HOLD":
      return "past_due";
    case "SUBSCRIPTION_STATE_CANCELED":
      return expiry && Date.parse(expiry) > now.getTime()
        ? "active"
        : "expired";
    case "SUBSCRIPTION_STATE_PAUSED":
    case "SUBSCRIPTION_STATE_EXPIRED":
      return "expired";
    // Pending: not paid yet (a slow payment method); nothing to apply.
    default:
      return null;
  }
}

/**
 * An order id without its renewal suffix: "GPA.1234-5678-9012-34567..3"
 * is the 4th payment of the subscription "GPA.1234-5678-9012-34567".
 */
export const subscriptionIdFromOrder = (orderId: string): string =>
  orderId.replace(/\.\.\d+$/, "");

export type PlayReading = {
  plan: PaidAccountPlan;
  productId: string;
  events: PaymentEvent[];
  acknowledged: boolean;
};

/**
 * What a verified Play subscription means for an account: a subscription
 * update (with the plan, D210) and, for its latest order, a payment.
 * Null when it isn't one of our plans or isn't paid yet. The payment's
 * amount is our NT$ price; Play charges the local price set in Play
 * Console (kept equal to ours for Taiwan).
 */
export function readPlaySubscription(
  userId: string,
  purchase: PlaySubscription,
  now: Date,
): PlayReading | null {
  const item = purchase.lineItems?.[0];
  const plan = item?.productId ? planFromProductId(item.productId) : null;
  const order = purchase.latestOrderId;
  if (!item?.productId || !plan || !order || !item.expiryTime) {
    return null;
  }
  const status = statusFromState(
    purchase.subscriptionState,
    item.expiryTime,
    now,
  );
  if (!status) return null;
  const test = purchase.testPurchase !== undefined;
  const occurredAt = now.toISOString();
  const accountPlan = accountPlanFor(plan.line, plan.tier);
  const { interval } = plan;
  const subscriptionId = subscriptionIdFromOrder(order);
  const events: PaymentEvent[] = [
    {
      // A state seen at a moment: the same state seen twice changes nothing.
      id: `${subscriptionId}:${purchase.subscriptionState}:${item.expiryTime}:${item.autoRenewingPlan?.autoRenewEnabled === false ? "ends" : "renews"}`,
      occurredAt,
      test,
      type: "subscription.updated",
      userId,
      subscriptionId,
      status,
      interval,
      periodEnd: item.expiryTime,
      cancelAtPeriodEnd: item.autoRenewingPlan?.autoRenewEnabled === false,
      plan: accountPlan,
    },
  ];
  if (status !== "expired") {
    const price = PLAN_PRICES[plan.line][plan.tier][interval];
    events.push({
      id: `order:${order}`,
      occurredAt,
      test,
      type: "payment.succeeded",
      userId,
      paymentId: order,
      amount: price.amount,
      currency: price.currency,
      interval,
    });
  }
  return {
    plan: accountPlan,
    productId: item.productId,
    events,
    acknowledged:
      purchase.acknowledgementState === "ACKNOWLEDGEMENT_STATE_ACKNOWLEDGED",
  };
}

/** A Real-time developer notification, as Pub/Sub pushes it. */
export type PlayNotice =
  | { kind: "subscription"; purchaseToken: string; productId: string }
  | { kind: "voided"; purchaseToken: string; orderId: string }
  | { kind: "test" };

/**
 * The notification in a Pub/Sub push body
 * ({ message: { data: base64(JSON) } }), or null when it isn't one for
 * this app. It only says "look again": what it grants is always read
 * back from Google with the token (auth/google-play.ts), so a forged
 * notice can change nothing.
 */
export function parsePlayNotice(
  body: string,
  packageName: string,
): PlayNotice | null {
  try {
    const push = JSON.parse(body) as { message?: { data?: string } };
    const data = push.message?.data;
    if (typeof data !== "string") return null;
    const notice = JSON.parse(Buffer.from(data, "base64").toString("utf8")) as {
      packageName?: string;
      subscriptionNotification?: {
        purchaseToken?: string;
        subscriptionId?: string;
      };
      voidedPurchaseNotification?: { purchaseToken?: string; orderId?: string };
      testNotification?: object;
    };
    if (notice.packageName !== packageName) return null;
    const sub = notice.subscriptionNotification;
    if (sub?.purchaseToken && sub.subscriptionId) {
      return {
        kind: "subscription",
        purchaseToken: sub.purchaseToken,
        productId: sub.subscriptionId,
      };
    }
    const voided = notice.voidedPurchaseNotification;
    if (voided?.purchaseToken && voided.orderId) {
      return {
        kind: "voided",
        purchaseToken: voided.purchaseToken,
        orderId: voided.orderId,
      };
    }
    return notice.testNotification ? { kind: "test" } : null;
  } catch {
    return null;
  }
}

/** A purchase token as Play makes them: long, URL-safe. */
export const isPurchaseToken = (value: unknown): value is string =>
  typeof value === "string" && /^[A-Za-z0-9._\-]{20,1000}$/.test(value);
