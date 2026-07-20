export interface RetryConfig {
  maxAttempts: number;
  baseDelayMs: number;
  maxDelayMs: number;
}

function envPositiveInt(name: string, fallback: number): number {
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
 * capped at maxDelayMs). Rethrows the last error once attempts are exhausted.
 */
export async function withRetry<T>(fn: () => Promise<T>, config: RetryConfig = getRetryConfig()): Promise<T> {
  let lastError: unknown;
  for (let attempt = 1; attempt <= config.maxAttempts; attempt++) {
    try {
      return await fn();
    } catch (err) {
      lastError = err;
      if (attempt === config.maxAttempts) break;
      const delay = Math.min(config.baseDelayMs * 2 ** (attempt - 1), config.maxDelayMs);
      await sleep(delay);
    }
  }
  throw lastError;
}

/** fetch() wrapped with retry + exponential backoff; a non-2xx response is treated as a retryable failure. */
export function fetchWithRetry(input: string, init?: RequestInit, config?: RetryConfig): Promise<Response> {
  return withRetry(async () => {
    const res = await fetch(input, init);
    if (!res.ok) throw new Error(`${input} responded with ${res.status} ${res.statusText}`);
    return res;
  }, config);
}
