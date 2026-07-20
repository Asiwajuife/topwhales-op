import { withRetry, fetchWithRetry, getRetryConfig } from "./retry";

describe("withRetry", () => {
  afterEach(() => {
    jest.useRealTimers();
  });

  it("returns the result on the first successful attempt without waiting", async () => {
    jest.useFakeTimers();
    const fn = jest.fn().mockResolvedValue("ok");

    const result = await withRetry(fn, { maxAttempts: 3, baseDelayMs: 1000, maxDelayMs: 10000 });

    expect(result).toBe("ok");
    expect(fn).toHaveBeenCalledTimes(1);
  });

  it("retries with exponential backoff and succeeds once the underlying call recovers", async () => {
    jest.useFakeTimers();
    const fn = jest
      .fn()
      .mockRejectedValueOnce(new Error("fail 1"))
      .mockRejectedValueOnce(new Error("fail 2"))
      .mockResolvedValueOnce("ok");

    const promise = withRetry(fn, { maxAttempts: 3, baseDelayMs: 1000, maxDelayMs: 10000 });

    await jest.advanceTimersByTimeAsync(0);
    expect(fn).toHaveBeenCalledTimes(1);

    await jest.advanceTimersByTimeAsync(1000); // backoff after attempt 1: baseDelayMs * 2^0
    expect(fn).toHaveBeenCalledTimes(2);

    await jest.advanceTimersByTimeAsync(2000); // backoff after attempt 2: baseDelayMs * 2^1
    expect(fn).toHaveBeenCalledTimes(3);

    await expect(promise).resolves.toBe("ok");
  });

  it("throws the last error once maxAttempts is exhausted, without a further wait after the final attempt", async () => {
    jest.useFakeTimers();
    const fn = jest.fn().mockRejectedValue(new Error("persistent failure"));

    const promise = withRetry(fn, { maxAttempts: 3, baseDelayMs: 10, maxDelayMs: 100 });
    const assertion = expect(promise).rejects.toThrow("persistent failure");

    await jest.advanceTimersByTimeAsync(10);
    await jest.advanceTimersByTimeAsync(20);
    await assertion;

    expect(fn).toHaveBeenCalledTimes(3);
  });

  it("caps the backoff delay at maxDelayMs", async () => {
    jest.useFakeTimers();
    const fn = jest
      .fn()
      .mockRejectedValueOnce(new Error("fail"))
      .mockRejectedValueOnce(new Error("fail"))
      .mockRejectedValueOnce(new Error("fail"))
      .mockResolvedValueOnce("ok");

    const promise = withRetry(fn, { maxAttempts: 4, baseDelayMs: 1000, maxDelayMs: 1500 });

    await jest.advanceTimersByTimeAsync(0);
    expect(fn).toHaveBeenCalledTimes(1);
    await jest.advanceTimersByTimeAsync(1000); // 1000 * 2^0 = 1000 (under cap)
    expect(fn).toHaveBeenCalledTimes(2);
    await jest.advanceTimersByTimeAsync(1500); // 1000 * 2^1 = 2000 -> capped to 1500
    expect(fn).toHaveBeenCalledTimes(3);
    await jest.advanceTimersByTimeAsync(1500); // 1000 * 2^2 = 4000 -> capped to 1500
    expect(fn).toHaveBeenCalledTimes(4);

    await expect(promise).resolves.toBe("ok");
  });
});

describe("getRetryConfig", () => {
  const ORIGINAL_ENV = process.env;

  beforeEach(() => {
    process.env = { ...ORIGINAL_ENV };
  });

  afterAll(() => {
    process.env = ORIGINAL_ENV;
  });

  it("uses sensible defaults when no env vars are set", () => {
    delete process.env.SIGNAL_FETCH_MAX_ATTEMPTS;
    delete process.env.SIGNAL_FETCH_BASE_DELAY_MS;
    delete process.env.SIGNAL_FETCH_MAX_DELAY_MS;

    expect(getRetryConfig()).toEqual({ maxAttempts: 3, baseDelayMs: 1000, maxDelayMs: 10000 });
  });

  it("reads valid values from env vars", () => {
    process.env.SIGNAL_FETCH_MAX_ATTEMPTS = "5";
    process.env.SIGNAL_FETCH_BASE_DELAY_MS = "500";
    process.env.SIGNAL_FETCH_MAX_DELAY_MS = "20000";

    expect(getRetryConfig()).toEqual({ maxAttempts: 5, baseDelayMs: 500, maxDelayMs: 20000 });
  });

  it("falls back to defaults for invalid (non-numeric or non-positive) env values", () => {
    process.env.SIGNAL_FETCH_MAX_ATTEMPTS = "not-a-number";
    process.env.SIGNAL_FETCH_BASE_DELAY_MS = "-5";
    process.env.SIGNAL_FETCH_MAX_DELAY_MS = "0";

    expect(getRetryConfig()).toEqual({ maxAttempts: 3, baseDelayMs: 1000, maxDelayMs: 10000 });
  });
});

describe("fetchWithRetry", () => {
  const originalFetch = global.fetch;

  afterEach(() => {
    global.fetch = originalFetch;
    jest.useRealTimers();
  });

  it("returns the response on a successful (ok) fetch, without retrying", async () => {
    const mockRes = { ok: true } as Response;
    global.fetch = jest.fn().mockResolvedValue(mockRes);

    const res = await fetchWithRetry("https://example.com", undefined, { maxAttempts: 3, baseDelayMs: 1, maxDelayMs: 1 });

    expect(res).toBe(mockRes);
    expect(global.fetch).toHaveBeenCalledTimes(1);
  });

  it("retries a non-ok response and eventually throws once attempts are exhausted", async () => {
    jest.useFakeTimers();
    const mockRes = { ok: false, status: 503, statusText: "Service Unavailable" } as Response;
    global.fetch = jest.fn().mockResolvedValue(mockRes);

    const promise = fetchWithRetry("https://example.com", undefined, { maxAttempts: 2, baseDelayMs: 10, maxDelayMs: 10 });
    const assertion = expect(promise).rejects.toThrow("503");

    await jest.advanceTimersByTimeAsync(10);
    await assertion;

    expect(global.fetch).toHaveBeenCalledTimes(2);
  });

  it("succeeds after a non-ok response is followed by an ok one", async () => {
    jest.useFakeTimers();
    const badRes = { ok: false, status: 500, statusText: "Server Error" } as Response;
    const goodRes = { ok: true } as Response;
    global.fetch = jest.fn().mockResolvedValueOnce(badRes).mockResolvedValueOnce(goodRes);

    const promise = fetchWithRetry("https://example.com", undefined, { maxAttempts: 3, baseDelayMs: 10, maxDelayMs: 10 });
    await jest.advanceTimersByTimeAsync(10);

    await expect(promise).resolves.toBe(goodRes);
    expect(global.fetch).toHaveBeenCalledTimes(2);
  });
});
