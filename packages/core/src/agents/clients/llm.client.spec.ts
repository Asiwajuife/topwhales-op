import { LlmClient } from "./llm.client";
import { ClaudeProvider } from "./providers/claude.provider";
import { OpenAiProvider } from "./providers/openai.provider";

function makeProvider(name: string, available: boolean) {
  return { name, available, generateJson: jest.fn() };
}

describe("LlmClient", () => {
  let claude: ReturnType<typeof makeProvider>;
  let openai: ReturnType<typeof makeProvider>;
  let client: LlmClient;
  const ORIGINAL_ENV = { ...process.env };

  beforeEach(() => {
    claude = makeProvider("claude", true);
    openai = makeProvider("openai", true);
    client = new LlmClient(claude as unknown as ClaudeProvider, openai as unknown as OpenAiProvider);
    delete process.env.LLM_DEFAULT_PROVIDER;
    delete process.env.LLM_STAGE_SCORING_PROVIDER;
  });

  afterEach(() => {
    process.env = { ...ORIGINAL_ENV };
  });

  it("routes to Claude by default when no stage or env override is set", async () => {
    claude.generateJson.mockResolvedValue({ ok: true });

    const result = await client.generateJson({ system: "s", prompt: "p" });

    expect(result).toEqual({ ok: true });
    expect(claude.generateJson).toHaveBeenCalledTimes(1);
    expect(openai.generateJson).not.toHaveBeenCalled();
  });

  it("routes a specific stage to its configured provider (e.g. cost-saving scoring override)", async () => {
    process.env.LLM_STAGE_SCORING_PROVIDER = "openai";
    openai.generateJson.mockResolvedValue({ ok: true });

    await client.generateJson({ system: "s", prompt: "p", stage: "scoring" });

    expect(openai.generateJson).toHaveBeenCalledTimes(1);
    expect(claude.generateJson).not.toHaveBeenCalled();
  });

  it("leaves stages without a specific override on the default provider", async () => {
    process.env.LLM_STAGE_SCORING_PROVIDER = "openai";
    claude.generateJson.mockResolvedValue({ ok: true });

    await client.generateJson({ system: "s", prompt: "p", stage: "analysis" });

    expect(claude.generateJson).toHaveBeenCalledTimes(1);
    expect(openai.generateJson).not.toHaveBeenCalled();
  });

  it("honors LLM_DEFAULT_PROVIDER for any stage without its own override", async () => {
    process.env.LLM_DEFAULT_PROVIDER = "openai";
    openai.generateJson.mockResolvedValue({ ok: true });

    await client.generateJson({ system: "s", prompt: "p", stage: "roadmap" });

    expect(openai.generateJson).toHaveBeenCalledTimes(1);
  });

  it("falls back to the other configured provider when the primary throws", async () => {
    claude.generateJson.mockRejectedValue(new Error("Claude is down"));
    openai.generateJson.mockResolvedValue({ ok: true, via: "fallback" });

    const result = await client.generateJson({ system: "s", prompt: "p" });

    expect(result).toEqual({ ok: true, via: "fallback" });
    expect(claude.generateJson).toHaveBeenCalledTimes(1);
    expect(openai.generateJson).toHaveBeenCalledTimes(1);
  });

  it("falls back from a cost-routed secondary back to Claude when the secondary fails", async () => {
    process.env.LLM_STAGE_SCORING_PROVIDER = "openai";
    openai.generateJson.mockRejectedValue(new Error("OpenAI rate limited"));
    claude.generateJson.mockResolvedValue({ ok: true, via: "claude-fallback" });

    const result = await client.generateJson({ system: "s", prompt: "p", stage: "scoring" });

    expect(result).toEqual({ ok: true, via: "claude-fallback" });
  });

  it("propagates the original error when no fallback provider is available", async () => {
    openai.available = false;
    claude.generateJson.mockRejectedValue(new Error("Claude is down"));

    await expect(client.generateJson({ system: "s", prompt: "p" })).rejects.toThrow("Claude is down");
    expect(openai.generateJson).not.toHaveBeenCalled();
  });

  it("silently falls through to Claude when a configured stage override points at an unavailable provider", async () => {
    process.env.LLM_STAGE_SCORING_PROVIDER = "openai";
    openai.available = false;
    claude.generateJson.mockResolvedValue({ ok: true });

    const result = await client.generateJson({ system: "s", prompt: "p", stage: "scoring" });

    expect(result).toEqual({ ok: true });
    expect(claude.generateJson).toHaveBeenCalledTimes(1);
  });

  it("throws the underlying error (not a routing error) when the sole available provider fails and no fallback exists", async () => {
    openai.available = false;
    claude.generateJson.mockRejectedValue(new Error("auth error"));

    await expect(client.generateJson({ system: "s", prompt: "p" })).rejects.toThrow("auth error");
  });
});
