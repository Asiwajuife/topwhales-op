export interface RetryConfig {
  maxAttempts: number;
  baseDelayMs: number;
  maxDelayMs: number;
}

export interface RetryHooks {
  /** Decides whether a given error should be retried. Defaults to retrying on any error. */
  isRetryable?: (err: unknown) => boolean;
  /** Called right before the backoff sleep, once per retry (not called for the final, unretried failure). */
  onRetry?: (err: unknown, attempt: number, delayMs: number) => void;
}

export function envPositiveInt(name: string, fallback: number): number {
  const raw = process.env[name];
  const parsed = raw ? Number(raw) : NaN;
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

export function getRetryConfig(): RetryConfig {
  return {
    maxAttempts: envPositiveInt("SIGNAL_FETCH_MAX_ATTEMPTS", 3),
    baseDelayMs: envPositiveInt("SIGNAL_FETCH_BASE_DELAY_MS", 1000),
    maxDelayMs: envPositiveInt("SIGNAL_FETCH_MAX_DELAY_MS", 10000),
  };
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Retries an async operation with exponential backoff (baseDelayMs * 2^attempt,
 * capped at maxDelayMs). Rethrows immediately on a non-retryable error (per
 * `isRetryable`, default: everything is retryable) or once attempts are exhausted.
 */
export async function withRetry<T>(
  fn: () => Promise<T>,
  config: RetryConfig = getRetryConfig(),
  hooks: RetryHooks = {},
): Promise<T> {
  const isRetryable = hooks.isRetryable ?? (() => true);
  for (let attempt = 1; attempt <= config.maxAttempts; attempt++) {
    try {
      return await fn();
    } catch (err) {
      if (attempt === config.maxAttempts || !isRetryable(err)) throw err;
      const delay = Math.min(config.baseDelayMs * 2 ** (attempt - 1), config.maxDelayMs);
      hooks.onRetry?.(err, attempt, delay);
      await sleep(delay);
    }
  }
  // Unreachable: the loop always returns or throws.
  throw new Error("withRetry: exhausted attempts without a result");
}

/** fetch() wrapped with retry + exponential backoff; a non-2xx response is treated as a retryable failure. */
export function fetchWithRetry(input: string, init?: RequestInit, config?: RetryConfig): Promise<Response> {
  return withRetry(async () => {
    const res = await fetch(input, init);
    if (!res.ok) throw new Error(`${input} responded with ${res.status} ${res.statusText}`);
    return res;
  }, config);
}
