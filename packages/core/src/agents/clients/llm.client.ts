import { Injectable, Logger } from "@nestjs/common";
import Anthropic from "@anthropic-ai/sdk";

export interface LlmJsonOptions {
  system: string;
  prompt: string;
  maxTokens?: number;
}

export interface ChatMessage {
  role: "user" | "assistant";
  content: string;
}

export interface LlmStreamOptions {
  system: string;
  messages: ChatMessage[];
  maxTokens?: number;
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
      this.logger.error(`LLM response was not parseable JSON: ${text.slice(0, 200)}`);
      throw new Error("LLM did not return valid JSON");
    }

    return JSON.parse(jsonMatch[0]) as T;
  }

  /** Streams Claude's reply as plain-text deltas as they arrive, for a conversational (non-JSON) exchange. */
  async *streamChat(opts: LlmStreamOptions): AsyncGenerator<string> {
    const stream = this.client.messages.stream({
      model: this.model,
      max_tokens: opts.maxTokens ?? 1024,
      system: opts.system,
      messages: opts.messages,
    });

    for await (const event of stream) {
      if (event.type === "content_block_delta" && event.delta.type === "text_delta") {
        yield event.delta.text;
      }
    }
  }
}
