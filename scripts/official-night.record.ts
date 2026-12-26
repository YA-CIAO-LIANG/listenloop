/**
 * The night of 2026-12-26 (D307): fills every category to 20 published
 * official materials with the real providers. Each spec (official-night-
 * specs.ts) is written by AI, then split, translated, annotated, saved,
 * voiced, checked, and published by the shared pipeline (D99, D100).
 *
 *   npm run official:night                    # the plan and estimate
 *   OFFICIAL_YES=1 npm run official:night     # makes them
 *   SHARD=0/3 OFFICIAL_YES=1 npm run official:night   # a third of them
 *   LIMIT=1 OFFICIAL_YES=1 npm run official:night     # just the next one
 *   FINISH=1 OFFICIAL_YES=1 npm run official:night    # voice the drafts
 *
 * Joe approved US$8 for the night (2026-12-26): every language call
 * reserves its worst case first, and one that could take the run past
 * BUDGET_USD is refused, which stops the run. Shards share the budget
 * through the owner's daily batch allowance, raised for this run to the
 * same US$8. Speech is Azure F0 (free) up to SPEECH_CHARS for the night,
 * keeping the rest of December's free characters for learners; a
 * material voiced only in part stays a draft, finished when the free
 * tier resets: FINISH=1 voices what each draft still lacks and publishes
 * it (no language calls). Specs already made (.local/official-night-done.jsonl)
 * are skipped, so a stopped run can be started again.
 */
import { appendFileSync, existsSync, readFileSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";
import { expect, it } from "vitest";
import { supabaseAiCache } from "@/auth/ai-cache";
import { supabaseAudioStore } from "@/auth/audio-store";
import { supabaseUsageMeter } from "@/auth/creator";
import { getUsageSettings } from "@/auth/usage-settings";
import { composeBudget, describeBudget, maxCost } from "@/lib/ai/budgets";
import { meteredLanguage } from "@/lib/ai/metered";
import { toMicros } from "@/lib/ai/pricing";
import { getAiProviders } from "@/lib/ai/providers";
import { CATEGORIES, EXAMS } from "@/lib/categories";
import {
  checkGeneratedText,
  compositionPrompt,
  materialMeta,
  parseGenerationRequest,
} from "@/lib/custom-practice/generation";
import { withSpeakers } from "@/lib/custom-practice/speakers";
import { subtitleFromModel } from "@/lib/custom-practice/subtitle";
import type { Database } from "@/lib/supabase/database.types";
import { batchMeterOptions, emptyTally, guardedMeter, usd } from "./cost-guard";
import { nightSpecs } from "./official-night-specs";
import { buildOfficial, finishOfficial } from "./official-pipeline";

/** Joe's approval for the night (2026-12-26), shared by every shard. */
const BUDGET_USD = 8;
/** Azure F0 characters for the night; December's rest stays for learners. */
const SPEECH_CHARS = 200_000;
const DONE_FILE = ".local/official-night-done.jsonl";
const RETRIES = 3;
const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

const env = (name: string) => process.env[name]?.trim() ?? "";

export function monologueScenarios(): Set<string> {
  return new Set(
    CATEGORIES.flatMap((category) =>
      category.scenarios
        .filter((scenario) => scenario.format === "monologue")
        .map((scenario) => scenario.id),
    ),
  );
}

export function examTargets(): Record<string, string[]> {
  return Object.fromEntries(
    EXAMS.map((exam) => [exam.id, exam.targets.map((target) => target.id)]),
  );
}

type DoneRecord = { key: string; id: string; published: boolean };

/** The latest record for each spec made so far. */
function doneRecords(): Map<string, DoneRecord> {
  const records = new Map<string, DoneRecord>();
  if (!existsSync(DONE_FILE)) return records;
  for (const line of readFileSync(DONE_FILE, "utf8").split("\n")) {
    if (!line) continue;
    const record = JSON.parse(line) as DoneRecord;
    records.set(record.key, record);
  }
  return records;
}

it(
  "makes the night's official materials",
  { timeout: 86_400_000 },
  async () => {
    // Never in an unattended run (scripts/auto-continue/run.sh, D65).
    expect(env("LISTENLOOP_UNATTENDED"), "no paid calls unattended").not.toBe(
      "1",
    );
    const providers = getAiProviders(process.env);
    const url = env("NEXT_PUBLIC_SUPABASE_URL");
    const key = env("SUPABASE_SERVICE_ROLE_KEY");
    expect(providers, "AI providers configured in .env.local").not.toBeNull();
    expect(
      url && key,
      "Supabase URL and secret key in .env.local",
    ).toBeTruthy();
    const admin = createClient<Database>(url, key, {
      auth: { persistSession: false },
    });
    const { data: owner } = await admin
      .from("profiles")
      .select("user_id")
      .eq("number", 0)
      .maybeSingle();
    expect(owner, "the owner's profile (User 000)").toBeTruthy();
    const ownerId = owner!.user_id;

    const [shard, shards] = (env("SHARD") || "0/1").split("/").map(Number);
    const records = doneRecords();
    const done = new Set(records.keys());
    const specs = nightSpecs(monologueScenarios(), examTargets())
      .filter((spec, i) => i % shards === shard && !done.has(spec.key))
      .slice(0, Number(env("LIMIT")) || undefined);

    // The plan and its estimate, before anything is called.
    let worst = 0;
    for (const spec of specs) {
      const request = parseGenerationRequest(spec);
      expect(request, `spec ${spec.key}`).not.toBeNull();
      const prompt = compositionPrompt(request!);
      worst +=
        toMicros(maxCost(composeBudget(prompt), providers!.language.price)) * 4;
    }
    console.log(
      `${specs.length} to make (shard ${shard}/${shards}, ${done.size} done); worst case about ${usd(worst)}; budget ${usd(toMicros(BUDGET_USD))} for the night; speech up to ${SPEECH_CHARS} characters`,
    );
    if (env("FINISH") === "1") {
      const drafts = [...records.values()].filter((r) => !r.published);
      console.log(`${drafts.length} drafts without audio (FINISH=1)`);
    }
    if (env("OFFICIAL_YES") !== "1") {
      console.log("Dry run. Set OFFICIAL_YES=1 to make them.");
      return;
    }

    const settings = await getUsageSettings(admin);
    const batch = batchMeterOptions(settings);
    const options = {
      ...batch,
      limits: {
        speech: SPEECH_CHARS,
        cost: Math.max(batch.limits.cost, toMicros(BUDGET_USD)),
      },
    };
    const total = emptyTally();
    const report: string[] = [];

    if (env("FINISH") === "1") {
      // Drafts the speech limit left without audio: voice and publish.
      const drafts = [...records.values()]
        .filter((r, i) => !r.published && i % shards === shard)
        .slice(0, Number(env("LIMIT")) || undefined);
      console.log(`${drafts.length} drafts to finish`);
      for (const draft of drafts) {
        const tally = { current: emptyTally(), total };
        const deps = {
          providers: providers!,
          meter: guardedMeter(
            supabaseUsageMeter(admin, ownerId, () => new Date(), options),
            tally,
            BUDGET_USD / shards,
            { speechInBudget: false },
          ),
          cache: supabaseAiCache(admin),
          store: supabaseAudioStore(admin),
        };
        const result = await finishOfficial(admin, deps, draft.id);
        if (!result.ok) {
          console.log(`  stop: ${draft.key} ${result.stage} ${result.reason}`);
          break;
        }
        appendFileSync(
          DONE_FILE,
          `${JSON.stringify({ ...draft, published: result.published })}\n`,
        );
        const state = result.published
          ? "published"
          : `draft (${result.problems.join(", ")})`;
        console.log(`  ✓ ${draft.key}\t${draft.id}\t${state}`);
        // The speech limit is reached: the rest waits for another run.
        if (!result.published) break;
      }
      console.log(
        `TOTAL\tin ${total.inputTokens} / out ${total.outputTokens} tokens\t${total.chars} chars\t${usd(total.micros)}\t${total.calls} calls`,
      );
      return;
    }
    // A call that merely failed (a busy or dropped connection) is tried
    // again later, at most RETRIES times; a refused one (budget, daily
    // limit) stops the run.
    const queue = [...specs];
    const tries = new Map<string, number>();
    const retry = async (key: string, what: string, reason: string) => {
      const n = (tries.get(key) ?? 0) + 1;
      tries.set(key, n);
      if (reason !== "failed" || n > RETRIES) {
        console.log(`  stop: ${what} ${reason}`);
        return false;
      }
      console.log(`  ${what} ${reason}; trying again later (${n}/${RETRIES})`);
      queue.push(specs.find((s) => s.key === key)!);
      await sleep(30_000);
      return true;
    };
    for (let spec = queue.shift(); spec; spec = queue.shift()) {
      const request = parseGenerationRequest(spec)!;
      const meta = materialMeta(request)!;
      const tally = { current: emptyTally(), total };
      const deps = {
        providers: providers!,
        meter: guardedMeter(
          supabaseUsageMeter(admin, ownerId, () => new Date(), options),
          tally,
          BUDGET_USD / shards,
          { speechInBudget: false },
        ),
        cache: supabaseAiCache(admin),
        store: supabaseAudioStore(admin),
      };
      console.log(`\n▶ ${spec.key} ${meta.category}/${meta.scenario}`);

      // 1. Write the text, with both titles and a subtitle (D83).
      const prompt = compositionPrompt(request);
      const written = await meteredLanguage(deps, composeBudget(prompt), () =>
        deps.providers.language.compose(prompt),
      );
      if (!written.ok) {
        if (await retry(spec.key, "compose", written.reason)) continue;
        break;
      }
      const text = checkGeneratedText(written.value, prompt.words);
      if (!text) {
        console.log("  the written text wasn't usable; skipped");
        continue;
      }
      let titleZh = text.titleZh;
      let subtitle = text.subtitle;
      if (!titleZh || !subtitle) {
        const input = {
          title: text.title,
          text: text.text,
          titleEn: text.title,
        };
        const described = await meteredLanguage(
          deps,
          describeBudget(input),
          () => deps.providers.language.describe(input),
        );
        if (!described.ok) {
          if (await retry(spec.key, "describe", described.reason)) continue;
          break;
        }
        const value = (described.value ?? {}) as { titleZh?: unknown };
        titleZh ||=
          typeof value.titleZh === "string" ? value.titleZh.trim() : "";
        subtitle ||= subtitleFromModel(described.value) ?? "";
      }

      // 2–6. Split, translate, annotate, save, voice, check, publish.
      const result = await buildOfficial(admin, deps, ownerId, {
        title: text.title,
        titleZh,
        subtitle,
        text: spec.format === "dialogue" ? withSpeakers(text.text) : text.text,
        format: spec.format,
        accent: spec.accent,
        meta,
      });
      if (!result.ok) {
        // Failing before the draft is saved leaves nothing behind.
        const before = ["segment", "translate", "notes"].includes(result.stage);
        if (before && (await retry(spec.key, result.stage, result.reason)))
          continue;
        console.log(`  stop: ${result.stage} ${result.reason}`);
        break;
      }
      appendFileSync(
        DONE_FILE,
        `${JSON.stringify({ key: spec.key, id: result.id, published: result.published })}\n`,
      );
      const c = tally.current;
      const state = result.published
        ? "published"
        : `draft (${result.problems.join(", ")})`;
      const line = `${spec.key}\t${result.id}\t${state}\t${text.title}｜${titleZh}\t${spec.level}\t${spec.format}\t${spec.accent}\t${result.sentences} sentences\tin ${c.inputTokens} / out ${c.outputTokens}\t${c.chars} chars\t${usd(c.micros)}`;
      console.log(`  ✓ ${line}`);
      report.push(line);
    }
    console.log("\nREPORT");
    for (const line of report) console.log(line);
    console.log(
      `TOTAL\tin ${total.inputTokens} / out ${total.outputTokens} tokens\t${total.chars} chars\t${usd(total.micros)}\t${total.calls} calls`,
    );
  },
);
