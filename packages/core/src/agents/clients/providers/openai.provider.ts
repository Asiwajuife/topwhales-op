import { Injectable, Logger } from "@nestjs/common";
import OpenAI from "openai";
import { LlmJsonOptions, LlmProvider } from "../llm-provider.interface";

/** Optional secondary provider — inert (never called) unless OPENAI_API_KEY is set. Existing
 *  agents work exactly as before if it's never configured. */
@Injectable()
export class OpenAiProvider implements LlmProvider {
  readonly name = "openai";
  private readonly logger = new Logger(OpenAiProvider.name);
  private readonly client: OpenAI | null;
  private readonly model = process.env.OPENAI_MODEL ?? "gpt-4o-mini";

  constructor() {
    const apiKey = process.env.OPENAI_API_KEY;
    this.client = apiKey ? new OpenAI({ apiKey }) : null;
  }

  get available(): boolean {
    return this.client !== null;
  }

  async generateJson<T>(opts: LlmJsonOptions): Promise<T> {
    if (!this.client) {
      throw new Error("OpenAI is not configured (OPENAI_API_KEY not set)");
    }

    const response = await this.client.chat.completions.create({
      model: this.model,
      max_completion_tokens: opts.maxTokens ?? 2048,
      response_format: { type: "json_object" },
      messages: [
        { role: "system", content: opts.system },
        { role: "user", content: opts.prompt },
      ],
    });

    const text = response.choices[0]?.message?.content ?? "";
    if (!text) {
      this.logger.error("OpenAI returned an empty response");
      throw new Error("OpenAI did not return a response");
    }

    try {
      return JSON.parse(text) as T;
    } catch {
      this.logger.error(`OpenAI response was not parseable JSON: ${text.slice(0, 200)}`);
      throw new Error("OpenAI did not return valid JSON");
    }
  }
}
