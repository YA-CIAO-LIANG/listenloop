"use client";

import { useLayoutEffect, useRef, useState, type ReactNode } from "react";

/** The least room kept between the tooltip and the window's edges. */
export const TOOLTIP_EDGE_PX = 8;

/**
 * How far to move a box sideways so it stays inside a window `viewport`
 * wide, at least `edge` from each side (D296). A box wider than the room
 * keeps its left side in view.
 */
export function shiftIntoView(
  box: { left: number; right: number },
  viewport: number,
  edge = TOOLTIP_EDGE_PX,
): number {
  if (box.left < edge) return edge - box.left;
  if (box.right > viewport - edge) {
    return Math.max(viewport - edge - box.right, edge - box.left);
  }
  return 0;
}

/**
 * A calendar day's hover tooltip (listening and writing calendars): above
 * the day, centred on it, and moved sideways when that would cross the
 * window's edge, as on the rightmost days of a narrow window (D296).
 */
export function CalendarTooltip({
  id,
  testId,
  children,
}: {
  id: string;
  testId?: string;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [shift, setShift] = useState(0);

  // Measured before paint, so it never shows cut off first.
  useLayoutEffect(() => {
    const box = ref.current?.getBoundingClientRect();
    if (!box) return;
    const width = document.documentElement.clientWidth || window.innerWidth;
    setShift(shiftIntoView(box, width));
    // Once per tooltip: it closes and opens anew for another day.
  }, []);

  return (
    <div
      ref={ref}
      id={id}
      role="tooltip"
      data-testid={testId}
      style={shift ? { marginLeft: shift } : undefined}
      className="absolute bottom-full left-1/2 z-10 mb-1 w-max max-w-[min(16rem,calc(100vw-1rem))] -translate-x-1/2 rounded-base border border-line surface-card p-3 text-left text-supporting"
    >
      {children}
    </div>
  );
}
