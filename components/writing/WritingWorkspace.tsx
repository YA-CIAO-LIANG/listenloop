"use client";

import { useTranslations } from "next-intl";
import { useEffect, useRef, type ReactNode } from "react";

/** The smallest the workspace gets (a short screen with the keyboard up). */
const MIN_HEIGHT_PX = 160;

/** Where the task and the answer sit side by side (`wide`, 64rem). */
const WIDE_QUERY = "(min-width: 64rem)";

/** Phones and tablets: the stacked layout (D230). */
function narrowScreen() {
  return !window.matchMedia(WIDE_QUERY).matches;
}

/** Where the learner types (where a phone's keyboard comes up). */
function isTextField(element: EventTarget | null) {
  return (
    element instanceof HTMLTextAreaElement ||
    (element instanceof HTMLInputElement &&
      ["text", "search", ""].includes(element.type))
  );
}

/**
 * Brings a workspace's top to the top of what's visible (phones and
 * tablets only, D230). It ends at the bottom of the screen, so at the top
 * it gets the whole visible height instead of what the header and the
 * title left on load (under 250px on an iPhone 15 with the consent
 * notice), and the box, the result, and the button all have room.
 * `element`: the workspace or anything in it.
 */
export function bringWorkspaceToTop(element: HTMLElement | null) {
  const workspace = element?.closest<HTMLElement>(
    '[data-testid="writing-workspace"]',
  );
  if (!workspace || !narrowScreen()) return;
  const offset = window.visualViewport?.offsetTop ?? 0;
  if (Math.abs(workspace.getBoundingClientRect().top - offset) > 1) {
    workspace.scrollIntoView({ block: "start" });
  }
}

/**
 * A result just appeared in a workspace (a checked sentence, D230). On
 * phones and tablets: the workspace to the top, and focus from the answer
 * box to the main button (Next), so the keyboard goes away and the result
 * has the room it freed; Enter or a tap on the button goes on. Then the
 * result itself in view inside the answer column.
 */
export function showWorkspaceResult(result: HTMLElement | null) {
  if (!result) return;
  const workspace = result.closest<HTMLElement>(
    '[data-testid="writing-workspace"]',
  );
  if (workspace && narrowScreen()) {
    const active = document.activeElement;
    if (isTextField(active) && workspace.contains(active as Node)) {
      workspace
        .querySelector<HTMLButtonElement>(
          "[data-workspace-actions] button:not([disabled])",
        )
        ?.focus({ preventScroll: true });
    }
    bringWorkspaceToTop(workspace);
  }
  result.scrollIntoView({ block: "nearest" });
}

/**
 * Keeps an element's bottom at the bottom of what's visible: the visual
 * viewport's bottom (above a phone's keyboard, D193) minus the element's
 * top. Recomputed on scroll, resize, and keyboard changes.
 */
export function useFitToViewport(
  ref: React.RefObject<HTMLElement | null>,
  /** The whole visible height, the page scrolled to it (the chat room). */
  { full = false }: { full?: boolean } = {},
) {
  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    let frame = 0;
    let tallest = 0;
    let first = true;
    const fit = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const view = window.visualViewport;
        const visible = view ? view.height : window.innerHeight;
        tallest = Math.max(tallest, visible);
        // The keyboard came up while writing here: bring the whole
        // workspace into view, its top at the top of the screen.
        if (
          visible < tallest * 0.8 &&
          element.contains(document.activeElement) &&
          element.getBoundingClientRect().top > (view?.offsetTop ?? 0) + 1
        ) {
          element.scrollIntoView({ block: "start" });
        }
        const bottom = (view?.offsetTop ?? 0) + visible;
        const top = full
          ? (view?.offsetTop ?? 0)
          : Math.max(0, element.getBoundingClientRect().top);
        element.style.height = `${Math.max(MIN_HEIGHT_PX, Math.floor(bottom - top))}px`;
        // Full height: once it has its height, bring it to the top.
        if (full && first) {
          first = false;
          element.scrollIntoView({ block: "start" });
        }
      });
    };
    fit();
    // Whatever above it changes height (a notice, the header) moves it.
    const observer = new ResizeObserver(fit);
    observer.observe(document.body);
    window.addEventListener("scroll", fit, { passive: true });
    window.addEventListener("resize", fit);
    window.visualViewport?.addEventListener("resize", fit);
    window.visualViewport?.addEventListener("scroll", fit);
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
      window.removeEventListener("scroll", fit);
      window.removeEventListener("resize", fit);
      window.visualViewport?.removeEventListener("resize", fit);
      window.visualViewport?.removeEventListener("scroll", fit);
    };
  }, [ref, full]);
}

/**
 * Where the learner writes (D193): the task and the answer box in view
 * together, without scrolling the page.
 *
 * - Wide screens: the task on the left, the answer on the right, each
 *   scrolling on its own.
 * - Phones and tablets: the task as one line on top (opens to the full
 *   task and scoring points), then the audio controls, then the answer
 *   box, which takes the rest. The whole block ends at the bottom of
 *   what's visible, so with the keyboard up the box, the word count, and
 *   the button stay above it. As soon as the learner works in it, or a
 *   result shows, it comes to the top of the screen (D230): the whole
 *   visible height, not what the header left.
 */
export function WritingWorkspace({
  summary,
  task,
  audio,
  children,
  label,
  summaryLang,
  actions,
}: {
  /** "en" when the summary is the English task. */
  summaryLang?: string;
  /** One line: the task, shortened. Phones only. */
  summary: ReactNode;
  /** The full task: what to write, notes, scoring points. */
  task: ReactNode;
  /** Sound controls, fixed above the answer box. */
  audio?: ReactNode;
  /** The answer box and its bar; fills the space left. */
  children: ReactNode;
  /** The answer column's name for screen readers. */
  label?: string;
  /**
   * The main button(s), fixed under the answer column (not scrolled with
   * it): the same place every step, above a phone's keyboard (D199).
   */
  actions?: ReactNode;
}) {
  const t = useTranslations("writing.workspace");
  const ref = useRef<HTMLDivElement>(null);
  useFitToViewport(ref);
  return (
    <div
      ref={ref}
      data-testid="writing-workspace"
      // Working in it brings it to the top on phones (D230): a text box
      // focused, or a tap that's done (a click). Not on a button's focus:
      // that comes with the press, and moving the page then would make
      // the release miss the button.
      onFocusCapture={(e) => {
        if (isTextField(e.target)) bringWorkspaceToTop(e.currentTarget);
      }}
      onClickCapture={(e) => bringWorkspaceToTop(e.currentTarget)}
      className="flex h-dvh min-h-40 flex-col gap-3 wide:grid wide:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] wide:gap-8"
    >
      <details className="group shrink-0 rounded-base border border-line bg-surface wide:hidden">
        <summary className="tap flex min-h-11 cursor-pointer items-center gap-2 px-3 py-2 text-supporting">
          <span className="min-w-0 flex-1 truncate" lang={summaryLang}>
            {summary}
          </span>
          <span className="shrink-0 text-accent-ink group-open:hidden">
            {t("more")}
          </span>
          <span className="hidden shrink-0 text-accent-ink group-open:inline">
            {t("less")}
          </span>
        </summary>
        <div className="max-h-[45dvh] overflow-y-auto border-t border-line px-3 py-3">
          {task}
        </div>
      </details>
      <section
        aria-label={t("task")}
        className="hidden min-h-0 overflow-y-auto pr-2 wide:block"
      >
        {task}
      </section>
      <section
        aria-label={label ?? t("answer")}
        className="flex min-h-0 flex-1 flex-col gap-3"
      >
        {audio && <div className="shrink-0">{audio}</div>}
        <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto">
          {children}
        </div>
        {actions && (
          <div
            data-workspace-actions
            className="flex shrink-0 flex-wrap justify-end gap-2"
          >
            {actions}
          </div>
        )}
      </section>
    </div>
  );
}
