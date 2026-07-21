export interface ModelPricing {
  inputPerMillion: number;
  outputPerMillion: number;
}

// Standard (non-cached, non-batch) Claude API pricing per million tokens.
// Source: https://platform.claude.com/docs/en/about-claude/pricing (checked 2026-07-21).
function sonnet5Pricing(): ModelPricing {
  // Introductory pricing runs through 2026-08-31; standard pricing applies after.
  const introEndsAt = Date.UTC(2026, 8, 1); // 2026-09-01T00:00:00Z
  return Date.now() >= introEndsAt
    ? { inputPerMillion: 3, outputPerMillion: 15 }
    : { inputPerMillion: 2, outputPerMillion: 10 };
}

const MODEL_PRICING: Record<string, ModelPricing | (() => ModelPricing)> = {
  "claude-fable-5": { inputPerMillion: 10, outputPerMillion: 50 },
  "claude-opus-4-8": { inputPerMillion: 5, outputPerMillion: 25 },
  "claude-opus-4-7": { inputPerMillion: 5, outputPerMillion: 25 },
  "claude-opus-4-6": { inputPerMillion: 5, outputPerMillion: 25 },
  "claude-opus-4-5": { inputPerMillion: 5, outputPerMillion: 25 },
  "claude-opus-4-1": { inputPerMillion: 15, outputPerMillion: 75 },
  "claude-sonnet-5": sonnet5Pricing,
  "claude-sonnet-4-6": { inputPerMillion: 3, outputPerMillion: 15 },
  "claude-sonnet-4-5": { inputPerMillion: 3, outputPerMillion: 15 },
  "claude-haiku-4-5-20251001": { inputPerMillion: 1, outputPerMillion: 5 },
  "claude-haiku-4-5": { inputPerMillion: 1, outputPerMillion: 5 },
  "claude-haiku-3-5": { inputPerMillion: 0.8, outputPerMillion: 4 },
};

// Used only if ANTHROPIC_MODEL is set to something not in the table above, so cost estimation
// never throws — priced at Sonnet 5 rates since that's this app's configured default model.
const FALLBACK_PRICING: ModelPricing = { inputPerMillion: 2, outputPerMillion: 10 };

export function getModelPricing(model: string): ModelPricing {
  const entry = MODEL_PRICING[model];
  if (!entry) return FALLBACK_PRICING;
  return typeof entry === "function" ? entry() : entry;
}

export function estimateCostUsd(model: string, inputTokens: number, outputTokens: number): number {
  const pricing = getModelPricing(model);
  return (inputTokens / 1_000_000) * pricing.inputPerMillion + (outputTokens / 1_000_000) * pricing.outputPerMillion;
}
