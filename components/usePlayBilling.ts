"use client";

import { useEffect, useState } from "react";
import type { PlayConfirmResult } from "@/app/billing/play-actions";
import { PLAY_BILLING_METHOD } from "@/lib/payments/google-play";

/**
 * Buying with Google Play inside the Android app (D311). Chrome gives a
 * Trusted Web Activity the Digital Goods API when the app was built with
 * Play Billing on (android/twa-manifest.json); anywhere else — a browser,
 * an iPhone — it's missing, and the hook says so.
 */
type DigitalGoodsService = {
  getDetails(itemIds: string[]): Promise<unknown[]>;
};

declare global {
  interface Window {
    getDigitalGoodsService?: (
      serviceProvider: string,
    ) => Promise<DigitalGoodsService | null>;
  }
}

export type PlayBuyResult =
  PlayConfirmResult | { ok: false; reason: "cancelled" };

export async function detectPlayBilling(
  win: Pick<Window, "getDigitalGoodsService"> | undefined = typeof window ===
  "undefined"
    ? undefined
    : window,
): Promise<boolean> {
  if (!win?.getDigitalGoodsService || typeof PaymentRequest === "undefined") {
    return false;
  }
  try {
    return (await win.getDigitalGoodsService(PLAY_BILLING_METHOD)) != null;
  } catch {
    return false;
  }
}

/**
 * Shows Google Play's payment sheet for a subscription, then has the
 * server confirm it with Google. Closing the sheet is "cancelled".
 */
export async function buyWithPlay(
  productId: string,
  confirm: (input: {
    productId: string;
    purchaseToken: string;
  }) => Promise<PlayConfirmResult>,
): Promise<PlayBuyResult> {
  const request = new PaymentRequest(
    [{ supportedMethods: PLAY_BILLING_METHOD, data: { sku: productId } }],
    // Play shows its own price; the API needs a total all the same.
    { total: { label: "Total", amount: { currency: "TWD", value: "0" } } },
  );
  let response: PaymentResponse;
  try {
    response = await request.show();
  } catch {
    return { ok: false, reason: "cancelled" };
  }
  const purchaseToken = (response.details as { purchaseToken?: unknown })
    .purchaseToken;
  const result =
    typeof purchaseToken === "string"
      ? await confirm({ productId, purchaseToken }).catch(
          (): PlayConfirmResult => ({ ok: false, reason: "failed" }),
        )
      : ({ ok: false, reason: "invalid" } as const);
  await response.complete(result.ok ? "success" : "fail").catch(() => {});
  return result;
}

/** Whether this is the Android app with Google Play Billing available. */
export function usePlayBilling(enabled: boolean): boolean {
  const [available, setAvailable] = useState(false);
  useEffect(() => {
    if (!enabled) return;
    let live = true;
    void detectPlayBilling().then((yes) => {
      if (live) setAvailable(yes);
    });
    return () => {
      live = false;
    };
  }, [enabled]);
  return available;
}
