import Anthropic from "@anthropic-ai/sdk";
import { envPositiveInt, RetryConfig } from "../sources/retry";

export function getAnthropicRetryConfig(): RetryConfig {
  return {
    maxAttempts: envPositiveInt("ANTHROPIC_MAX_ATTEMPTS", 3),
    baseDelayMs: envPositiveInt("ANTHROPIC_RETRY_BASE_DELAY_MS", 1000),
    maxDelayMs: envPositiveInt("ANTHROPIC_RETRY_MAX_DELAY_MS", 10000),
  };
}

/**
 * Rate limits, connection/timeout errors, and 5xx are transient — worth
 * retrying. Bad requests, auth/permission failures, not-found, and
 * conflict/validation errors are the caller's fault and won't succeed on
 * retry, so they're left alone.
 */
export function isRetryableAnthropicError(err: unknown): boolean {
  if (err instanceof Anthropic.APIUserAbortError) return false;
  if (err instanceof Anthropic.RateLimitError) return true;
  if (err instanceof Anthropic.APIConnectionError) return true; // covers APIConnectionTimeoutError too
  if (err instanceof Anthropic.InternalServerError) return true;
  if (err instanceof Anthropic.APIError) return typeof err.status === "number" && err.status >= 500;
  return false;
}

export function describeAnthropicError(err: unknown): string {
  if (err instanceof Anthropic.APIError) {
    return `${err.constructor.name}${err.status ? ` (status ${err.status})` : ""}: ${err.message}`;
  }
  return err instanceof Error ? err.message : String(err);
}
