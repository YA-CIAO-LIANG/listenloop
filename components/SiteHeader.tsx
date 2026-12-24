import Link from "next/link";
import type { ReactNode } from "react";
import { useTranslations } from "next-intl";
import { AQUARIUM_ENABLED } from "@/lib/features";
import { ButtonLink } from "./ButtonLink";
import { Divider } from "./Divider";
import { LanguageToggle } from "./LanguageToggle";
import { RewardBadge } from "./RewardBadge";
import { ThemeToggle } from "./ThemeToggle";
import { AreaNavLink } from "./AreaNavLink";
import { AreaTabs } from "./writing/AreaTabs";

/**
 * Wordmark, "Progress", "Shared", and (signed in) "My materials" on the
 * left; "+ Create a practice" (admins who can create), rewards, language,
 * and theme toggles on the right, then the account control when accounts
 * are on (passed in by the layout, which reads the session on the server).
 * Both groups wrap on narrow screens, so every link stays visible (D48);
 * there, the theme toggle is in the footer instead (D86).
 */
export function SiteHeader({
  account,
  showMaterials = false,
  showCreate = false,
  showAdmin = false,
}: {
  account?: ReactNode;
  /** "My materials", for signed-in users (D48). */
  showMaterials?: boolean;
  /** "+ Create a practice", for admins while creating is admin-only (D26). */
  showCreate?: boolean;
  /** "Admin", the dashboard's entry, for admins only (D56). */
  showAdmin?: boolean;
}) {
  const t = useTranslations("common");

  return (
    <header className="border-b border-line print:hidden">
      <div className="mx-auto flex max-w-content flex-wrap items-center justify-between gap-x-6 gap-y-2 px-4 py-3 split:px-6">
        <nav
          aria-label={t("mainNav")}
          className="flex flex-wrap items-baseline gap-x-6 gap-y-1"
        >
          <Link href="/" className="tap font-display text-h3">
            {t("appName")}
          </Link>
          {/* Listening or writing (WritingLoop, D187). */}
          {/* The side panel (D281): only the wordmark, progress, and the
              account; it's narrow, and practicing is what it's for. */}
          <div className="contents ext:hidden">
            <AreaTabs
              listening={t("listening")}
              writing={t("writing")}
              label={t("practiceArea")}
            />
            <AreaNavLink
              listening={{ href: "/#library", label: t("library") }}
              writing={{
                href: "/writing#writing-library",
                label: t("promptLibrary"),
              }}
              className="tap text-supporting text-ink-muted underline-offset-4 hover:text-ink hover:underline"
            />
          </div>
          <AreaNavLink
            listening={{ href: "/practices", label: t("myPractices") }}
            writing={{ href: "/writing/progress", label: t("myPractices") }}
            className="tap text-supporting text-ink-muted underline-offset-4 hover:text-ink hover:underline"
          />
          <div className="contents ext:hidden">
            {showMaterials && (
              // Each area's own stats (D271).
              <AreaNavLink
                listening={{ href: "/stats", label: t("stats") }}
                writing={{ href: "/writing/stats", label: t("stats") }}
                className="tap text-supporting text-ink-muted underline-offset-4 hover:text-ink hover:underline"
              />
            )}
            <AreaNavLink
              listening={{ href: "/explore", label: t("explore") }}
              writing={null}
              className="tap text-supporting text-ink-muted underline-offset-4 hover:text-ink hover:underline"
            />
            {showMaterials && (
              <Link
                href="/classroom"
                className="tap text-supporting text-ink-muted underline-offset-4 hover:text-ink hover:underline"
              >
                {t("classroom")}
              </Link>
            )}
            {showMaterials && (
              <AreaNavLink
                listening={{ href: "/materials", label: t("materials") }}
                writing={{
                  href: "/writing/mine",
                  label: t("myPrompts"),
                }}
                className="tap text-supporting text-ink-muted underline-offset-4 hover:text-ink hover:underline"
              />
            )}
            {showAdmin && (
              <Link
                href="/admin/official"
                className="tap text-supporting text-ink-muted underline-offset-4 hover:text-ink hover:underline"
              >
                {t("official")}
              </Link>
            )}
            {showAdmin && (
              <Link
                href="/admin"
                className="tap text-supporting text-ink-muted underline-offset-4 hover:text-ink hover:underline"
              >
                {t("admin")}
              </Link>
            )}
          </div>
        </nav>
        {/* Narrow screens: the controls wrap, without the dividers between. */}
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 split:gap-x-3">
          <div className="contents ext:hidden">
            {showCreate && (
              <ButtonLink href="/materials/new" variant="primary" size="sm">
                <span aria-hidden="true">+</span>
                {t("createPractice")}
              </ButtonLink>
            )}
            {AQUARIUM_ENABLED && (
              <>
                <RewardBadge />
                <Divider
                  orientation="vertical"
                  className="my-2 hidden split:block"
                />
              </>
            )}
            <LanguageToggle />
            {/* Phones: the theme moves to the footer, saving a row (D86). */}
            <div className="hidden items-center gap-x-3 split:flex">
              <Divider orientation="vertical" className="my-2" />
              <ThemeToggle />
            </div>
          </div>
          {account && (
            <>
              <Divider
                orientation="vertical"
                className="my-2 hidden split:block"
              />
              {account}
            </>
          )}
        </div>
      </div>
    </header>
  );
}
