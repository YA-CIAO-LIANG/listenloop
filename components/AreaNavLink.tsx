"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

/** Whether a path is in WritingLoop's half of the site (D187). */
export const inWritingArea = (pathname: string) =>
  pathname === "/writing" || pathname.startsWith("/writing/");

/**
 * A header link that goes to its own area's page (D224): listening and
 * writing keep their content apart, so "My progress" in the writing area
 * opens writing's progress, not listening's. `writing: null` hides the
 * link there (a listening-only page, like shared materials).
 */
export function AreaNavLink({
  listening,
  writing,
  className,
}: {
  listening: { href: string; label: string };
  writing: { href: string; label: string } | null;
  className: string;
}) {
  const pathname = usePathname() ?? "/";
  const link = inWritingArea(pathname) ? writing : listening;
  if (!link) return null;
  return (
    <Link href={link.href} className={className}>
      {link.label}
    </Link>
  );
}
