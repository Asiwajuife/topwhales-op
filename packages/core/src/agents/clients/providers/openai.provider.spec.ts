import { OpenAiProvider } from "./openai.provider";

function withMockedClient(provider: OpenAiProvider, create: jest.Mock) {
  (provider as unknown as { client: { chat: { completions: { create: jest.Mock } } } }).client = {
    chat: { completions: { create } },
  };
}

describe("OpenAiProvider", () => {
  const originalKey = process.env.OPENAI_API_KEY;
  let provider: OpenAiProvider;

  beforeEach(() => {
    process.env.OPENAI_API_KEY = "sk-test-key";
    provider = new OpenAiProvider();
  });

  afterEach(() => {
    if (originalKey === undefined) delete process.env.OPENAI_API_KEY;
    else process.env.OPENAI_API_KEY = originalKey;
  });

  it("requests JSON mode and parses the message content", async () => {
    const create = jest.fn().mockResolvedValue({ choices: [{ message: { content: '{"demand": 8}' } }] });
    withMockedClient(provider, create);

    const result = await provider.generateJson<{ demand: number }>({ system: "s", prompt: "p" });

    expect(result).toEqual({ demand: 8 });
    expect(create).toHaveBeenCalledWith(
      expect.objectContaining({
        response_format: { type: "json_object" },
        messages: [
          { role: "system", content: "s" },
          { role: "user", content: "p" },
        ],
      }),
    );
  });

  it("throws when the response content is empty", async () => {
    withMockedClient(provider, jest.fn().mockResolvedValue({ choices: [{ message: { content: "" } }] }));

    await expect(provider.generateJson({ system: "s", prompt: "p" })).rejects.toThrow("OpenAI did not return a response");
  });

  it("throws when the response content isn't valid JSON", async () => {
    withMockedClient(provider, jest.fn().mockResolvedValue({ choices: [{ message: { content: "not json" } }] }));

    await expect(provider.generateJson({ system: "s", prompt: "p" })).rejects.toThrow("OpenAI did not return valid JSON");
  });

  it("propagates an SDK-level failure unchanged", async () => {
    withMockedClient(provider, jest.fn().mockRejectedValue(new Error("rate limit exceeded")));

    await expect(provider.generateJson({ system: "s", prompt: "p" })).rejects.toThrow("rate limit exceeded");
  });

  it("throws a clear configuration error if called when no API key was ever set (defensive; available should already be false)", async () => {
    delete process.env.OPENAI_API_KEY;
    const unconfigured = new OpenAiProvider();

    await expect(unconfigured.generateJson({ system: "s", prompt: "p" })).rejects.toThrow("OpenAI is not configured");
  });

  it("reports available only when OPENAI_API_KEY is set", () => {
    expect(provider.available).toBe(true);

    delete process.env.OPENAI_API_KEY;
    expect(new OpenAiProvider().available).toBe(false);
  });
});
