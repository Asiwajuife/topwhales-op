import { Injectable, Logger } from "@nestjs/common";
import Anthropic from "@anthropic-ai/sdk";
import { LlmJsonOptions, LlmProvider } from "../llm-provider.interface";

@Injectable()
export class ClaudeProvider implements LlmProvider {
  readonly name = "claude";
  private readonly logger = new Logger(ClaudeProvider.name);
  private readonly client: Anthropic;
  private readonly model = process.env.ANTHROPIC_MODEL ?? "claude-sonnet-5";

  constructor() {
    this.client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });
  }

  get available(): boolean {
    return !!process.env.ANTHROPIC_API_KEY;
  }

  async generateJson<T>(opts: LlmJsonOptions): Promise<T> {
    const response = await this.client.messages.create({
      model: this.model,
      max_tokens: opts.maxTokens ?? 2048,
      system: opts.system,
      messages: [{ role: "user", content: opts.prompt }],
    });

    const block = response.content.find((b) => b.type === "text");
    const text = block && block.type === "text" ? block.text : "";

    const jsonMatch = text.match(/\{[\s\S]*\}|\[[\s\S]*\]/);
    if (!jsonMatch) {
      this.logger.error(`Claude response was not parseable JSON: ${text.slice(0, 200)}`);
      throw new Error("Claude did not return valid JSON");
    }

    return JSON.parse(jsonMatch[0]) as T;
  }
}
