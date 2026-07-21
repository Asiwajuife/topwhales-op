import { Logger } from "@nestjs/common";
import Anthropic, { APIError } from "@anthropic-ai/sdk";
import { LlmClient } from "./llm.client";

function makeApiError<T extends APIError>(
  Ctor: new (status: number | undefined, error: object | undefined, message: string | undefined, headers: undefined) => T,
  status: number | undefined,
  message: string,
): T {
  return new Ctor(status, {}, message, undefined);
}

function mockTextResponse(json: unknown, usage?: { input_tokens: number; output_tokens: number }) {
  return { content: [{ type: "text", text: JSON.stringify(json) }], usage } as Anthropic.Message;
}

const ENV_KEYS = ["ANTHROPIC_MAX_ATTEMPTS", "ANTHROPIC_RETRY_BASE_DELAY_MS", "ANTHROPIC_RETRY_MAX_DELAY_MS"] as const;

describe("LlmClient.generateJson", () => {
  let llm: LlmClient;
  let create: jest.Mock;
  const originalEnv: Record<string, string | undefined> = {};

  beforeEach(() => {
    for (const key of ENV_KEYS) originalEnv[key] = process.env[key];
    process.env.ANTHROPIC_API_KEY = "test-key";

    llm = new LlmClient();
    create = jest.fn();
    (llm as unknown as { client: { messages: { create: jest.Mock } } }).client.messages.create = create;
  });

  afterEach(() => {
    jest.useRealTimers();
    jest.restoreAllMocks();
    for (const key of ENV_KEYS) {
      if (originalEnv[key] === undefined) delete process.env[key];
      else process.env[key] = originalEnv[key];
    }
  });

  it("returns parsed JSON on the first successful call, without retrying", async () => {
    create.mockResolvedValue(mockTextResponse({ ok: true }));

    const result = await llm.generateJson({ system: "s", prompt: "p" });

    expect(result).toEqual({ ok: true });
    expect(create).toHaveBeenCalledTimes(1);
  });

  it("retries a rate limit error and succeeds on the next attempt", async () => {
    jest.useFakeTimers();
    create
      .mockRejectedValueOnce(makeApiError(Anthropic.RateLimitError, 429, "rate limited"))
      .mockResolvedValueOnce(mockTextResponse({ ok: true }));

    const promise = llm.generateJson({ system: "s", prompt: "p" });
    await jest.advanceTimersByTimeAsync(1000);

    await expect(promise).resolves.toEqual({ ok: true });
    expect(create).toHaveBeenCalledTimes(2);
  });

  it("retries a 5xx internal server error", async () => {
    jest.useFakeTimers();
    create
      .mockRejectedValueOnce(makeApiError(Anthropic.InternalServerError, 500, "server error"))
      .mockResolvedValueOnce(mockTextResponse({ ok: true }));

    const promise = llm.generateJson({ system: "s", prompt: "p" });
    await jest.advanceTimersByTimeAsync(1000);

    await expect(promise).resolves.toEqual({ ok: true });
    expect(create).toHaveBeenCalledTimes(2);
  });

  it("retries a connection/timeout error", async () => {
    jest.useFakeTimers();
    create
      .mockRejectedValueOnce(new Anthropic.APIConnectionError({ message: "connection failed" }))
      .mockResolvedValueOnce(mockTextResponse({ ok: true }));

    const promise = llm.generateJson({ system: "s", prompt: "p" });
    await jest.advanceTimersByTimeAsync(1000);

    await expect(promise).resolves.toEqual({ ok: true });
    expect(create).toHaveBeenCalledTimes(2);
  });

  it("does not retry a bad request error — fails on the first attempt", async () => {
    const err = makeApiError(Anthropic.BadRequestError, 400, "bad request");
    create.mockRejectedValue(err);

    await expect(llm.generateJson({ system: "s", prompt: "p" })).rejects.toBe(err);
    expect(create).toHaveBeenCalledTimes(1);
  });

  it("does not retry an authentication error — fails on the first attempt", async () => {
    const err = makeApiError(Anthropic.AuthenticationError, 401, "unauthorized");
    create.mockRejectedValue(err);

    await expect(llm.generateJson({ system: "s", prompt: "p" })).rejects.toBe(err);
    expect(create).toHaveBeenCalledTimes(1);
  });

  it("gives up after exhausting retries on a persistent rate limit error", async () => {
    jest.useFakeTimers();
    process.env.ANTHROPIC_MAX_ATTEMPTS = "2";
    process.env.ANTHROPIC_RETRY_BASE_DELAY_MS = "10";
    process.env.ANTHROPIC_RETRY_MAX_DELAY_MS = "10";
    const err = makeApiError(Anthropic.RateLimitError, 429, "still limited");
    create.mockRejectedValue(err);

    const promise = llm.generateJson({ system: "s", prompt: "p" });
    const assertion = expect(promise).rejects.toBe(err);
    await jest.advanceTimersByTimeAsync(10);
    await assertion;

    expect(create).toHaveBeenCalledTimes(2);
  });

  it("logs a warning per retry attempt and an error when giving up, tagged with the caller's label", async () => {
    jest.useFakeTimers();
    process.env.ANTHROPIC_MAX_ATTEMPTS = "2";
    process.env.ANTHROPIC_RETRY_BASE_DELAY_MS = "10";
    const warnSpy = jest.spyOn(Logger.prototype, "warn").mockImplementation(() => undefined);
    const errorSpy = jest.spyOn(Logger.prototype, "error").mockImplementation(() => undefined);
    const err = makeApiError(Anthropic.RateLimitError, 429, "limited");
    create.mockRejectedValue(err);

    const promise = llm.generateJson({ system: "s", prompt: "p", label: "TestAgent.call" });
    const assertion = expect(promise).rejects.toBe(err);
    await jest.advanceTimersByTimeAsync(10);
    await assertion;

    expect(warnSpy).toHaveBeenCalledWith(expect.stringMatching(/^\[TestAgent\.call\].*retrying/));
    expect(errorSpy).toHaveBeenCalledWith(expect.stringMatching(/^\[TestAgent\.call\].*gave up/));
  });

  it("does not log a retry warning for a non-retryable error, only the give-up error", async () => {
    const warnSpy = jest.spyOn(Logger.prototype, "warn").mockImplementation(() => undefined);
    const errorSpy = jest.spyOn(Logger.prototype, "error").mockImplementation(() => undefined);
    const err = makeApiError(Anthropic.BadRequestError, 400, "bad request");
    create.mockRejectedValue(err);

    await expect(llm.generateJson({ system: "s", prompt: "p", label: "TestAgent.call" })).rejects.toBe(err);

    expect(warnSpy).not.toHaveBeenCalled();
    expect(errorSpy).toHaveBeenCalledWith(expect.stringMatching(/^\[TestAgent\.call\].*not retryable/));
  });

  it("throws without retrying when the response has no parseable JSON", async () => {
    create.mockResolvedValue({ content: [{ type: "text", text: "not json at all" }] });

    await expect(llm.generateJson({ system: "s", prompt: "p" })).rejects.toThrow("LLM did not return valid JSON");
    expect(create).toHaveBeenCalledTimes(1);
  });

  it("calls onUsage with token counts and an estimated cost after a successful response", async () => {
    create.mockResolvedValue(mockTextResponse({ ok: true }, { input_tokens: 1000, output_tokens: 500 }));
    const onUsage = jest.fn();

    await llm.generateJson({ system: "s", prompt: "p", onUsage });

    // Default model (claude-sonnet-5) is priced at $2/$10 per million input/output tokens through 2026-08-31.
    expect(onUsage).toHaveBeenCalledWith({
      inputTokens: 1000,
      outputTokens: 500,
      estimatedCostUsd: (1000 / 1_000_000) * 2 + (500 / 1_000_000) * 10,
    });
  });

  it("still calls onUsage even when the response isn't parseable JSON, since the call was still billed", async () => {
    create.mockResolvedValue({
      content: [{ type: "text", text: "not json at all" }],
      usage: { input_tokens: 10, output_tokens: 5 },
    });
    const onUsage = jest.fn();

    await expect(llm.generateJson({ system: "s", prompt: "p", onUsage })).rejects.toThrow();

    expect(onUsage).toHaveBeenCalledWith(expect.objectContaining({ inputTokens: 10, outputTokens: 5 }));
  });

  it("defaults token counts to 0 when the response has no usage field", async () => {
    create.mockResolvedValue(mockTextResponse({ ok: true }));
    const onUsage = jest.fn();

    await llm.generateJson({ system: "s", prompt: "p", onUsage });

    expect(onUsage).toHaveBeenCalledWith({ inputTokens: 0, outputTokens: 0, estimatedCostUsd: 0 });
  });
});
