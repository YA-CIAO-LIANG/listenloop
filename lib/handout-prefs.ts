/**
 * How the bilingual handout is laid out, and which parts it shows (Joe,
 * 2026-12-26, D306). Kept on this device; printing follows the same
 * choice.
 * - `sections`: the sentences, then the vocabulary table, then grammar
 *   (the handout as it was);
 * - `bySentence`: each sentence followed by its own words and grammar.
 */
export const HANDOUT_LAYOUTS = ["sections", "bySentence"] as const;
export type HandoutLayout = (typeof HANDOUT_LAYOUTS)[number];

export const HANDOUT_FIELDS = [
  "zh",
  "chunks",
  "connected",
  "vocab",
  "grammar",
  "examples",
  "ipa",
] as const;
export type HandoutField = (typeof HANDOUT_FIELDS)[number];

export type HandoutPrefs = {
  layout: HandoutLayout;
  fields: Record<HandoutField, boolean>;
};

export const DEFAULT_HANDOUT_PREFS: HandoutPrefs = {
  layout: "sections",
  fields: {
    zh: true,
    chunks: true,
    connected: true,
    vocab: true,
    grammar: true,
    examples: true,
    ipa: true,
  },
};

export const HANDOUT_PREFS_KEY = "ll-handout:v1";

/**
 * The choice as saved: the layout's place in its list and the hidden
 * fields' places, so only numbers this module makes are stored.
 */
export function serializeHandoutPrefs(prefs: HandoutPrefs): string {
  return JSON.stringify({
    layout: Math.max(0, HANDOUT_LAYOUTS.indexOf(prefs.layout)),
    hidden: HANDOUT_FIELDS.flatMap((field, index) =>
      prefs.fields[field] ? [] : [index],
    ),
  });
}

/** The saved choice, or the default where it's missing or broken. */
export function parseHandoutPrefs(saved: string | null): HandoutPrefs {
  if (!saved) return DEFAULT_HANDOUT_PREFS;
  try {
    const data: unknown = JSON.parse(saved);
    if (!data || typeof data !== "object") return DEFAULT_HANDOUT_PREFS;
    const { layout, hidden } = data as Record<string, unknown>;
    const hiddenSet = new Set(Array.isArray(hidden) ? hidden : []);
    return {
      layout:
        typeof layout === "number" && HANDOUT_LAYOUTS[layout]
          ? HANDOUT_LAYOUTS[layout]
          : DEFAULT_HANDOUT_PREFS.layout,
      fields: Object.fromEntries(
        HANDOUT_FIELDS.map((field, index) => [field, !hiddenSet.has(index)]),
      ) as Record<HandoutField, boolean>,
    };
  } catch {
    return DEFAULT_HANDOUT_PREFS;
  }
}
