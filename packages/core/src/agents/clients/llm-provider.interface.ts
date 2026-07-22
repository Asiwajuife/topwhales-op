export interface LlmJsonOptions {
  system: string;
  prompt: string;
  maxTokens?: number;
}

/** A provider-agnostic backend capable of executing a structured (JSON) LLM call. Anything that
 *  implements this can stand in for any other — LlmClient is the only thing that decides which
 *  one actually runs a given call. */
export interface LlmProvider {
  readonly name: string;
  /** Whether this provider is usable right now (e.g. has an API key configured). */
  readonly available: boolean;
  generateJson<T>(opts: LlmJsonOptions): Promise<T>;
}
