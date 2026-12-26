import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { playBillingEnabled } from "@/auth/google-play";
import { getPriceView } from "@/auth/prices";
import { getSignedInUser } from "@/auth/session";
import { onWaitlist } from "@/app/plans/actions";
import { PriceSurvey } from "@/components/PriceSurvey";
import { PricingPlans } from "@/components/PricingPlans";
import { isIntentSource } from "@/lib/intent";
import { isBillingPeriod, isPaidPlan } from "@/lib/payments/pricing";
import { isPlanLine, planFor, planParts } from "@/lib/plans";
import { studentStatus } from "@/lib/student";
import { publicPageMetadata } from "@/i18n/metadata";

/** Title, description, canonical, and hreflang (D167). */
export function generateMetadata(): Promise<Metadata> {
  return publicPageMetadata("/pricing");
}

/**
 * Plans and pricing (D102): public. Paying isn't open yet, so subscribing
 * is a fake door with the waiting list; `?from=` says which page sent the
 * visitor, and `?plan=&period=` (back from signing in) reopens the offer.
 */
export default async function PricingPage({
  searchParams,
}: PageProps<"/pricing">) {
  const [t, user, joined, params, view] = await Promise.all([
    getTranslations("pricing"),
    getSignedInUser(),
    onWaitlist(),
    searchParams,
    getPriceView(),
  ]);
  const plan = user ? planFor(user) : null;
  const parts = plan ? planParts(plan) : null;
  const source = isIntentSource(params.from) ? params.from : "direct";
  // Back from signing in: the line (D210; "all" before lines), tier, period.
  const open =
    isPaidPlan(params.plan) && isBillingPeriod(params.period)
      ? {
          line: isPlanLine(params.line) ? params.line : ("all" as const),
          tier: params.plan,
          period: params.period,
        }
      : null;
  return (
    <main className="mx-auto w-full max-w-content flex-1 px-4 py-12 split:px-6">
      <h1 className="font-display text-h1">{t("title")}</h1>
      <p className="mt-4 max-w-reading text-ink-muted">{t("intro")}</p>
      <div className="mt-8">
        <PricingPlans
          signedIn={user !== null}
          current={plan === null || plan === "admin" ? null : (parts ?? "free")}
          joined={joined}
          source={source}
          open={open}
          initialLine={isPlanLine(params.line) ? params.line : undefined}
          student={user ? studentStatus(user.studentVerifiedAt) : null}
          prices={view.prices}
          playBilling={playBillingEnabled()}
        />
      </div>
      {/* After a while on the page, once per device (D174). */}
      <div className="mt-10">
        <PriceSurvey context="pricing" />
      </div>
    </main>
  );
}
