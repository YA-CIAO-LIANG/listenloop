"use server";

import { revalidatePath } from "next/cache";
import { confirmPurchase, playConfig, playDeps } from "@/auth/google-play";
import { allowAction } from "@/auth/rate-limit";
import { getSignedInUser } from "@/auth/session";
import { isPurchaseToken } from "@/lib/payments/google-play";

export type PlayConfirmResult =
  | { ok: true }
  | {
      ok: false;
      reason: "signed-out" | "off" | "invalid" | "pending" | "taken" | "failed";
    };

/**
 * Called by the Android app right after Google Play's payment sheet
 * succeeds (D311): the server reads the purchase back from Google and,
 * if it's real and paid, puts the plan on the signed-in account.
 */
export async function confirmPlayPurchase(input: {
  productId: string;
  purchaseToken: string;
}): Promise<PlayConfirmResult> {
  const user = await getSignedInUser();
  if (!user) return { ok: false, reason: "signed-out" };
  const config = playConfig();
  const deps = config ? playDeps(config) : null;
  if (!deps) return { ok: false, reason: "off" };
  if (
    typeof input?.productId !== "string" ||
    !isPurchaseToken(input.purchaseToken)
  ) {
    return { ok: false, reason: "invalid" };
  }
  if (!(await allowAction("billing", user.id))) {
    return { ok: false, reason: "failed" };
  }
  try {
    const result = await confirmPurchase(
      deps,
      user.id,
      input.productId,
      input.purchaseToken,
      new Date(),
    );
    if (result.ok) revalidatePath("/", "layout");
    return result;
  } catch (error) {
    console.error(`[google-play] confirm: ${String(error)}`);
    return { ok: false, reason: "failed" };
  }
}
