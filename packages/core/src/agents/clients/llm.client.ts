import { Injectable, Logger } from "@nestjs/common";
import Anthropic from "@anthropic-ai/sdk";
import { withRetry } from "../sources/retry";
import { describeAnthropicError, getAnthropicRetryConfig, isRetryableAnthropicError } from "./anthropic-retry";
import { estimateCostUsd } from "./anthropic-pricing";

export interface LlmUsage {
  inputTokens: number;
  outputTokens: number;
  estimatedCostUsd: number;
}

export interface LlmJsonOptions {
  system: string;
  prompt: string;
  maxTokens?: number;
  /** Identifies the calling agent/purpose in retry and failure logs, e.g. "ScoringAgent.score". */
  label?: string;
  /** Called once per retry attempt, letting the caller track retry counts (e.g. per signal) without parsing logs. */
  onRetry?: () => void;
  /** Called once per successful API response with token usage and its estimated cost. */
  onUsage?: (usage: LlmUsage) => void;
}

@Injectable()
export class LlmClient {
  private readonly logger = new Logger(LlmClient.name);
  private readonly client: Anthropic;
  private readonly model = process.env.ANTHROPIC_MODEL ?? "claude-sonnet-5";

  constructor() {
    this.client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });
  }

  /** Calls Claude and parses the response as JSON. Caller's prompt must instruct JSON-only output. */
  async generateJson<T>(opts: LlmJsonOptions): Promise<T> {
    const label = opts.label ?? "LlmClient.generateJson";

    const response = await withRetry(
      () =>
        this.client.messages.create({
          model: this.model,
          max_tokens: opts.maxTokens ?? 2048,
          system: opts.system,
          messages: [{ role: "user", content: opts.prompt }],
        }),
      getAnthropicRetryConfig(),
      {
        isRetryable: isRetryableAnthropicError,
        onRetry: (err, attempt, delayMs) => {
          this.logger.warn(`[${label}] Claude call failed on attempt ${attempt} (${describeAnthropicError(err)}) — retrying in ${delayMs}ms`);
          opts.onRetry?.();
        },
      },
    ).catch((err) => {
      const reason = isRetryableAnthropicError(err) ? "retries exhausted" : "not retryable";
      this.logger.error(`[${label}] Claude call gave up (${reason}): ${describeAnthropicError(err)}`);
      throw err;
    });

    const inputTokens = response.usage?.input_tokens ?? 0;
    const outputTokens = response.usage?.output_tokens ?? 0;
    opts.onUsage?.({
      inputTokens,
      outputTokens,
      estimatedCostUsd: estimateCostUsd(this.model, inputTokens, outputTokens),
    });

    const block = response.content.find((b) => b.type === "text");
    const text = block && block.type === "text" ? block.text : "";

    const jsonMatch = text.match(/\{[\s\S]*\}|\[[\s\S]*\]/);
    if (!jsonMatch) {
      this.logger.error(`[${label}] LLM response was not parseable JSON: ${text.slice(0, 200)}`);
      throw new Error("LLM did not return valid JSON");
    }

    return JSON.parse(jsonMatch[0]) as T;
  }
}
