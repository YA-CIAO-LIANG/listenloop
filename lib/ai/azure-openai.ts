import { cleanModelInput } from "./input-guard";
import {
  annotateBudget,
  auditBudget,
  composeBudget,
  describeBudget,
  newsBudget,
  reviseBudget,
  segmentBudget,
  translateBudget,
  type LanguageBudget,
  writingBudget,
  backCheckBudget,
  chatBudget,
  rewriteBudget,
} from "./budgets";
import { WRITING_SCHEMA, writingInstructions } from "@/lib/writing/prompts";
import { CHAT_SCHEMA, chatInstructions } from "@/lib/writing/chat/prompts";
import {
  BACK_CHECK_INSTRUCTIONS,
  BACK_CHECK_SCHEMA,
} from "@/lib/writing/back-check/prompts";
import {
  REWRITE_INSTRUCTIONS,
  REWRITE_SCHEMA,
} from "@/lib/writing/rewrite/prompts";
import { GUESSABLE_CATEGORIES } from "@/lib/categories";
import { postToProvider, probeProvider } from "./http";
import { RICH_NOTES_SCHEMA } from "./notes-schema";
import { LANGUAGE_PRICES, tokenCost, type TokenPrice } from "./pricing";
import {
  AUDIT_INSTRUCTIONS,
  composeInstructions,
  DESCRIBE_INSTRUCTIONS,
  NEWS_INSTRUCTIONS,
  REVISE_INSTRUCTIONS,
  notesInstructions,
  PROMPT_VERSION,
  SEGMENT_INSTRUCTIONS,
  TRANSLATE_INSTRUCTIONS,
} from "./prompts";
import {
  ProviderError,
  type Billed,
  type CallUsage,
  type LanguageProvider,
} from "./types";

/**
 * Translation, notes, splitting, and generated text with Azure OpenAI
 * (D40): the v1 chat completions API with strict JSON-schema output, on
 * the deployment named in AZURE_OPENAI_DEPLOYMENT. The model name picks
 * the price (lib/ai/pricing.ts) and the settings below; a model without
 * both isn't used, so no call goes uncounted.
 */
export type AzureOpenAiConfig = {
  /** https://<resource>.openai.azure.com */
  endpoint: string;
  apiKey: string;
  deployment: string;
  /** The deployed model, e.g. "gpt-5-mini". */
  model: string;
};

/**
 * Per model: reasoning models (gpt-5 family) take a reasoning effort and
 * no temperature; the others take a temperature.
 */
export const AZURE_MODEL_SETTINGS: Readonly<
  Record<string, { reasoning: "minimal" } | { temperature: true }>
> = {
  "gpt-5-mini": { reasoning: "minimal" },
  "gpt-4.1-mini": { temperature: true },
};

export function azureModelPrice(model: string): TokenPrice | null {
  return AZURE_MODEL_SETTINGS[model]
    ? (LANGUAGE_PRICES[`azure-openai/${model}`] ?? null)
    : null;
}

/** An https URL on Azure, without a trailing slash; null otherwise. */
export function azureEndpoint(value: string): string | null {
  try {
    const url = new URL(value);
    if (
      url.protocol !== "https:" ||
      !/\.(openai\.azure\.com|cognitiveservices\.azure\.com|services\.ai\.azure\.com)$/.test(
        url.hostname,
      )
    ) {
      return null;
    }
    return url.origin;
  } catch {
    return null;
  }
}

const STRING = { type: "string" } as const;
const object = (properties: Record<string, unknown>) => ({
  type: "object",
  properties,
  required: Object.keys(properties),
  additionalProperties: false,
});

/** Strict mode: every property required, nothing else allowed. */
export const AZURE_SCHEMAS = {
  // WritingLoop (D187).
  writing: WRITING_SCHEMA,
  chat: CHAT_SCHEMA,
  "back-check": BACK_CHECK_SCHEMA,
  rewrite: REWRITE_SCHEMA,
  translations: object({ translations: { type: "array", items: STRING } }),
  notes: RICH_NOTES_SCHEMA,
  segments: object({
    lines: { type: "array", items: { type: "array", items: STRING } },
  }),
  // D153: the closest category, for a text the learner didn't file.
  composition: object({
    title: STRING,
    titleZh: STRING,
    subtitle: STRING,
    category: { type: "string", enum: [...GUESSABLE_CATEGORIES] },
    lines: { type: "array", items: STRING },
  }),
  news: object({
    title: STRING,
    titleZh: STRING,
    subtitle: STRING,
    lines: { type: "array", items: STRING },
  }),
  description: object({ titleEn: STRING, titleZh: STRING, subtitle: STRING }),
  revision: object({
    status: { type: "string", enum: ["changed", "unchanged", "refused"] },
    reason: STRING,
    lines: { type: "array", items: STRING },
  }),
  audit: object({
    items: {
      type: "array",
      items: object({
        i: { type: "integer" },
        ok: { type: "boolean" },
        issue: STRING,
      }),
    },
  }),
} as const;

type ChatCompletion = {
  choices?: {
    finish_reason?: string;
    message?: { content?: string | null; refusal?: string | null };
  }[];
  usage?: { prompt_tokens?: number; completion_tokens?: number };
};

/** Tokens from a chat completion (reasoning is part of completion_tokens). */
export function azureUsage(
  response: ChatCompletion,
  price: TokenPrice,
  chars: number,
): CallUsage {
  const inputTokens = response.usage?.prompt_tokens ?? 0;
  const outputTokens = response.usage?.completion_tokens ?? 0;
  return {
    inputTokens,
    outputTokens,
    chars,
    costUsd: tokenCost(price, inputTokens, outputTokens),
  };
}

/** The JSON answer, or a ProviderError that carries what it cost. */
export function completionJson(
  response: ChatCompletion,
  usage: CallUsage,
): unknown {
  const choice = response.choices?.[0];
  const fail = (why: string, code: string) =>
    new ProviderError("failed", `Azure OpenAI: ${why}`, usage, {
      status: 200,
      code,
    });
  if (choice?.finish_reason === "length")
    throw fail("cut off at the token cap", "length");
  // What the provider's safety system or the model wouldn't write (D123).
  const filtered = (why: string, code: string) =>
    new ProviderError("filtered", `Azure OpenAI: ${why}`, usage, {
      status: 200,
      code,
    });
  if (choice?.finish_reason === "content_filter")
    throw filtered("content filter", "content_filter");
  if (choice?.message?.refusal) throw filtered("the model refused", "refusal");
  const text = choice?.message?.content;
  if (!text)
    throw fail(`empty answer (${choice?.finish_reason ?? "none"})`, "empty");
  try {
    return JSON.parse(text);
  } catch {
    throw fail("the answer wasn't JSON", "not-json");
  }
}

export function azureOpenAiLanguage(
  config: AzureOpenAiConfig,
  fetchImpl: typeof fetch = fetch,
): LanguageProvider {
  const knownPrice = azureModelPrice(config.model);
  const endpoint = azureEndpoint(config.endpoint);
  if (!knownPrice || !endpoint) {
    throw new Error(
      `Azure OpenAI: unsupported model "${config.model}" or endpoint`,
    );
  }
  const price: TokenPrice = knownPrice;
  const settings = AZURE_MODEL_SETTINGS[config.model];
  const url = `${endpoint}/openai/v1/chat/completions`;

  async function generate(
    name: keyof typeof AZURE_SCHEMAS,
    instructions: string,
    input: unknown,
    budget: LanguageBudget,
    temperature = 0.2,
  ): Promise<Billed<unknown>> {
    const response = await postToProvider(
      url,
      {
        headers: {
          "content-type": "application/json",
          "api-key": config.apiKey,
        },
        body: JSON.stringify({
          model: config.deployment,
          messages: [
            { role: "system", content: instructions },
            // Learners' text as data, cleaned of hidden characters (D159).
            { role: "user", content: JSON.stringify(cleanModelInput(input)) },
          ],
          response_format: {
            type: "json_schema",
            json_schema: { name, strict: true, schema: AZURE_SCHEMAS[name] },
          },
          max_completion_tokens: budget.maxOutputTokens,
          ...("reasoning" in settings
            ? { reasoning_effort: settings.reasoning }
            : { temperature }),
        }),
      },
      fetchImpl,
      "Azure OpenAI",
    );
    const completion = (await response.json()) as ChatCompletion;
    const usage = azureUsage(completion, price, budget.inputChars);
    return { value: completionJson(completion, usage), usage };
  }

  return {
    id: `azure-openai/${config.model}/p${PROMPT_VERSION}`,
    price,
    // An empty conversation reaches the deployment but is refused before
    // the model runs: 400 means the endpoint, key, and deployment are all
    // right, and nothing is billed. 401: the key; 404: the endpoint or
    // deployment name (D49).
    checkConnection: () =>
      probeProvider(
        url,
        {
          method: "POST",
          headers: {
            "content-type": "application/json",
            "api-key": config.apiKey,
          },
          body: JSON.stringify({ model: config.deployment, messages: [] }),
        },
        fetchImpl,
        (status) => status === 400 || status === 200,
      ),
    async translate(texts, { from, to, flagUnclear }) {
      const { value, usage } = await generate(
        "translations",
        TRANSLATE_INSTRUCTIONS(from, to, flagUnclear),
        { lines: texts },
        translateBudget(texts),
      );
      const result = value as { translations?: unknown };
      // The caller checks the count and contents (translateCached).
      return {
        value: Array.isArray(result.translations)
          ? (result.translations as string[])
          : [],
        usage,
      };
    },
    async compose(prompt) {
      // More varied than translation where the model takes a temperature.
      return generate(
        "composition",
        composeInstructions(prompt),
        prompt,
        composeBudget(prompt),
        0.9,
      );
    },
    async describe(material) {
      return generate(
        "description",
        DESCRIBE_INSTRUCTIONS,
        material,
        describeBudget(material),
      );
    },
    async auditTranslations(input) {
      return generate("audit", AUDIT_INSTRUCTIONS, input, auditBudget(input));
    },
    async rewriteNews(input) {
      return generate("news", NEWS_INSTRUCTIONS, input, newsBudget(input), 0.5);
    },
    async reviewWriting(input) {
      return generate(
        "writing",
        writingInstructions(input.rubric),
        input,
        writingBudget(input),
      );
    },
    async chatTurn(input) {
      return generate(
        "chat",
        chatInstructions(input),
        input,
        chatBudget(input),
        0.7,
      );
    },
    async checkBack(input) {
      return generate(
        "back-check",
        BACK_CHECK_INSTRUCTIONS,
        input,
        backCheckBudget(input),
      );
    },
    async rewriteEssay(input) {
      return generate(
        "rewrite",
        REWRITE_INSTRUCTIONS,
        input,
        rewriteBudget(input),
      );
    },
    async revise(input) {
      return generate(
        "revision",
        REVISE_INSTRUCTIONS,
        input,
        reviseBudget(input),
        0.5,
      );
    },
    async segment(lines, language) {
      const { value, usage } = await generate(
        "segments",
        SEGMENT_INSTRUCTIONS(language),
        { lines },
        segmentBudget(lines),
      );
      return { value: (value as { lines?: unknown }).lines, usage };
    },
    async annotate(sentences) {
      return generate(
        "notes",
        notesInstructions(sentences),
        { sentences: sentences.map((en, index) => ({ index, en })) },
        annotateBudget(sentences),
      );
    },
  };
}
