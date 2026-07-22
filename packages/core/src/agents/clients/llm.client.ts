import { Injectable, Logger } from "@nestjs/common";
import { LlmJsonOptions, LlmProvider } from "./llm-provider.interface";
import { stageProviderEnvVar } from "./llm-stage";
import { ClaudeProvider } from "./providers/claude.provider";
import { OpenAiProvider } from "./providers/openai.provider";

export type { LlmJsonOptions } from "./llm-provider.interface";

export interface LlmCallOptions extends LlmJsonOptions {
  /** Which pipeline stage is calling (e.g. "scoring") — used to resolve a per-stage provider
   *  override via LLM_STAGE_<STAGE>_PROVIDER. Omit for the workspace-wide default. */
  stage?: string;
}

/**
 * Provider-agnostic entry point every agent calls through — none of them talk to Claude or OpenAI
 * directly. Each call is routed to a primary provider (per-stage override, else LLM_DEFAULT_PROVIDER,
 * else Claude) and automatically retried against the other configured provider if the primary
 * fails, so a Claude outage or a missing key doesn't need agent-level handling.
 */
@Injectable()
export class LlmClient {
  private readonly logger = new Logger(LlmClient.name);
  private readonly providers: Record<string, LlmProvider>;

  constructor(
    private readonly claude: ClaudeProvider,
    private readonly openai: OpenAiProvider,
  ) {
    this.providers = { [claude.name]: claude, [openai.name]: openai };
  }

  async generateJson<T>(opts: LlmCallOptions): Promise<T> {
    const primary = this.resolveProvider(opts.stage);

    try {
      return await primary.generateJson<T>(opts);
    } catch (err) {
      const fallback = this.resolveFallback(primary);
      if (!fallback) throw err;

      this.logger.warn(
        `${primary.name} failed for stage "${opts.stage ?? "default"}" (${(err as Error).message}) — falling back to ${fallback.name}`,
      );
      return fallback.generateJson<T>(opts);
    }
  }

  /** Primary provider for a given stage: per-stage env override (if configured and available),
   *  else the workspace default (LLM_DEFAULT_PROVIDER), else Claude. Falls through to whatever's
   *  actually available rather than throwing on a misconfigured/unavailable override. */
  private resolveProvider(stage?: string): LlmProvider {
    const requested = (stage ? process.env[stageProviderEnvVar(stage)] : undefined) ?? process.env.LLM_DEFAULT_PROVIDER ?? "claude";

    const provider = this.providers[requested];
    if (provider?.available) return provider;

    if (requested !== "claude") {
      this.logger.warn(`Configured provider "${requested}" is not available — falling back to claude`);
    }
    return this.claude;
  }

  private resolveFallback(primary: LlmProvider): LlmProvider | null {
    const other = Object.values(this.providers).find((p) => p.name !== primary.name);
    return other?.available ? other : null;
  }
}
