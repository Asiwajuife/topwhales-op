import { estimateCostUsd, getModelPricing } from "./anthropic-pricing";

describe("anthropic-pricing", () => {
  afterEach(() => {
    jest.useRealTimers();
  });

  it("prices a known model using its per-million input/output rates", () => {
    expect(estimateCostUsd("claude-opus-4-8", 1_000_000, 1_000_000)).toBeCloseTo(5 + 25);
    expect(estimateCostUsd("claude-haiku-4-5", 1_000_000, 1_000_000)).toBeCloseTo(1 + 5);
  });

  it("scales linearly with token count", () => {
    expect(estimateCostUsd("claude-opus-4-8", 500_000, 0)).toBeCloseTo(2.5);
    expect(estimateCostUsd("claude-opus-4-8", 0, 500_000)).toBeCloseTo(12.5);
  });

  it("falls back to a default rate for an unrecognized model instead of throwing", () => {
    expect(() => estimateCostUsd("some-future-model-id", 1000, 1000)).not.toThrow();
    expect(getModelPricing("some-future-model-id")).toEqual(getModelPricing("claude-sonnet-5"));
  });

  it("uses Sonnet 5 introductory pricing before the 2026-09-01 cutover", () => {
    jest.useFakeTimers().setSystemTime(new Date("2026-08-31T23:59:59Z"));
    expect(getModelPricing("claude-sonnet-5")).toEqual({ inputPerMillion: 2, outputPerMillion: 10 });
  });

  it("uses standard Sonnet 5 pricing on and after the 2026-09-01 cutover", () => {
    jest.useFakeTimers().setSystemTime(new Date("2026-09-01T00:00:00Z"));
    expect(getModelPricing("claude-sonnet-5")).toEqual({ inputPerMillion: 3, outputPerMillion: 15 });
  });
});
