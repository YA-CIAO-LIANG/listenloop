import type { ReactNode } from "react";
import { AreaMessages } from "@/components/AreaMessages";
import { ExtensionListeningOnly } from "@/components/extension/ExtensionListeningOnly";

/**
 * WritingLoop's pages (D187) get the writing messages, and the writing
 * area's own color (teal, D217) for everything inside.
 */
export default function WritingLayout({ children }: { children: ReactNode }) {
  return (
    <AreaMessages area="writing">
      {/* Not in the extension's side panel, which is listening only. */}
      <ExtensionListeningOnly />
      <div data-area="writing" className="flex flex-1 flex-col ext:hidden">
        {children}
      </div>
    </AreaMessages>
  );
}
