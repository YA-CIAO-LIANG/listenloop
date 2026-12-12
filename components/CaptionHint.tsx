import { useTranslations } from "next-intl";

/**
 * Reminder below the player to turn captions off. YouTube shows captions
 * based on the viewer's own preference and offers no documented way to force
 * them off, and covering the player is not allowed (see CLAUDE.md). A
 * framed note, not muted small print: a first-time tester missed it and
 * saw the answers in the captions (2026-12-12 review).
 */
export function CaptionHint() {
  const t = useTranslations("player");
  return (
    <p className="mt-2 rounded-base border border-line surface-card px-4 py-3 text-supporting">
      <strong className="font-medium text-ink">{t("captionHintTitle")}</strong>{" "}
      <span className="text-ink-muted">{t("captionHint")}</span>
    </p>
  );
}
