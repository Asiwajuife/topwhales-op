import { ClaudeProvider } from "./claude.provider";

function withMockedClient(provider: ClaudeProvider, create: jest.Mock) {
  (provider as unknown as { client: { messages: { create: jest.Mock } } }).client = { messages: { create } };
}

describe("ClaudeProvider", () => {
  let provider: ClaudeProvider;

  beforeEach(() => {
    provider = new ClaudeProvider();
  });

  it("extracts and parses a JSON object from the response text", async () => {
    withMockedClient(
      provider,
      jest.fn().mockResolvedValue({ content: [{ type: "text", text: '{"demand": 8, "urgency": 7}' }] }),
    );

    const result = await provider.generateJson<{ demand: number; urgency: number }>({ system: "s", prompt: "p" });

    expect(result).toEqual({ demand: 8, urgency: 7 });
  });

  it("extracts JSON that's surrounded by prose, in case the model doesn't follow instructions exactly", async () => {
    withMockedClient(
      provider,
      jest.fn().mockResolvedValue({ content: [{ type: "text", text: 'Sure, here you go:\n{"ok": true}\nHope that helps!' }] }),
    );

    const result = await provider.generateJson<{ ok: boolean }>({ system: "s", prompt: "p" });

    expect(result).toEqual({ ok: true });
  });

  it("throws when the response contains no parseable JSON", async () => {
    withMockedClient(provider, jest.fn().mockResolvedValue({ content: [{ type: "text", text: "No JSON here." }] }));

    await expect(provider.generateJson({ system: "s", prompt: "p" })).rejects.toThrow("Claude did not return valid JSON");
  });

  it("propagates an SDK-level failure (e.g. auth error) unchanged", async () => {
    withMockedClient(provider, jest.fn().mockRejectedValue(new Error("Could not resolve authentication method")));

    await expect(provider.generateJson({ system: "s", prompt: "p" })).rejects.toThrow("Could not resolve authentication method");
  });

  it("reports unavailable when ANTHROPIC_API_KEY is not set", () => {
    const original = process.env.ANTHROPIC_API_KEY;
    delete process.env.ANTHROPIC_API_KEY;

    expect(new ClaudeProvider().available).toBe(false);

    if (original !== undefined) process.env.ANTHROPIC_API_KEY = original;
  });

  it("reports available when ANTHROPIC_API_KEY is set", () => {
    const original = process.env.ANTHROPIC_API_KEY;
    process.env.ANTHROPIC_API_KEY = "sk-ant-test";

    expect(new ClaudeProvider().available).toBe(true);

    if (original === undefined) delete process.env.ANTHROPIC_API_KEY;
    else process.env.ANTHROPIC_API_KEY = original;
  });
});
