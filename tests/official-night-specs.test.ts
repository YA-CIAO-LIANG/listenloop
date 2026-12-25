import { describe, expect, it } from "vitest";
import { CATEGORIES, EXAMS } from "@/lib/categories";
import {
  compositionPrompt,
  materialMeta,
  parseGenerationRequest,
} from "@/lib/custom-practice/generation";
import { nightSpecs } from "@/scripts/official-night-specs";

const monologues = new Set(
  CATEGORIES.flatMap((c) =>
    c.scenarios.filter((s) => s.format === "monologue").map((s) => s.id),
  ),
);
const targets = Object.fromEntries(
  EXAMS.map((e) => [e.id, e.targets.map((t) => t.id)]),
);
const specs = nightSpecs(monologues, targets);

describe("the night's official specs (D307)", () => {
  it("are all valid requests, each with its own key", () => {
    expect(new Set(specs.map((s) => s.key)).size).toBe(specs.length);
    for (const spec of specs) {
      const request = parseGenerationRequest(spec);
      expect(request, spec.key).not.toBeNull();
      expect(materialMeta(request!), spec.key).not.toBeNull();
      expect(compositionPrompt(request!).words, spec.key).toBeGreaterThan(0);
    }
  });

  it("files each in the category it's listed under", () => {
    for (const spec of specs) {
      const meta = materialMeta(parseGenerationRequest(spec)!)!;
      const [group] = spec.key.split(":");
      expect(meta.exam ?? meta.category, spec.key).toBe(group);
    }
  });

  it("brings the general categories up by 260, the exams by 88", () => {
    const exams = new Set<string>(EXAMS.map((e) => e.id));
    const general = specs.filter((s) => !exams.has(s.key.split(":")[0]));
    expect(general).toHaveLength(260);
    expect(specs.length - general.length).toBe(88);
  });

  it("spreads accents and levels", () => {
    const accents = new Set(specs.map((s) => s.accent));
    expect(accents).toEqual(new Set(["us", "gb", "au", "in"]));
    const levels = new Set(
      specs.filter((s) => !s.level.includes("-")).map((s) => s.level),
    );
    expect(levels).toEqual(new Set(["beginner", "intermediate", "advanced"]));
  });
});
