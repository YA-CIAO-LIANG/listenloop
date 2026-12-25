/**
 * How "Save as PDF" can work where the handout is open (D308). The
 * browser's print dialog doesn't open inside a frame (the extension's
 * side panel) or in the browsers built into chat and social apps (LINE,
 * Facebook, Instagram, WeChat), so the button would do nothing there:
 * a frame opens the handout in its own tab, which prints on arrival;
 * an in-app browser is asked to open the page in Chrome or Safari.
 */
export type PrintRoute = "print" | "newTab" | "inApp";

const IN_APP = /\bLine\/|FBAN|FBAV|Instagram|MicroMessenger|KAKAOTALK/i;

export function printRoute(userAgent: string, framed: boolean): PrintRoute {
  if (framed) return "newTab";
  if (IN_APP.test(userAgent)) return "inApp";
  return "print";
}

/** The query that makes the handout open the print dialog on arrival. */
export const PRINT_PARAM = "print";
